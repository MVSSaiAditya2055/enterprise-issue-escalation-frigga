const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const test = require('node:test');
const request = require('supertest');
const createApp = require('../src/app');
const Notification = require('../src/models/Notification');
const Ticket = require('../src/models/Ticket');
const TicketComment = require('../src/models/TicketComment');
const User = require('../src/models/User');
const { initializeDefaultPolicies } = require('../src/services/slaPolicyService');
const {
  createNotificationIntent,
  scanPendingNotifications
} = require('../src/services/notificationService');
const {
  developmentDatabaseName,
  enabled,
  testDatabaseName,
  testUri,
  validateDatabaseIsolation
} = require('../src/utils/testDatabaseIsolation');

test('comments and notifications enforce current access and safely retry durable intents', {
  skip: !enabled && 'Set an isolated MONGODB_TEST_URI to run MongoDB-backed comment and notification API tests.'
}, async () => {
  const createdUserIds = [];
  const createdTicketIds = [];
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && secret.length >= 32, 'JWT_SECRET must be configured for database-backed API tests.');

  async function createUser(role, name) {
    const user = await User.create({
      name,
      email: `${name.toLowerCase()}-${unique}@example.test`,
      passwordHash: await bcrypt.hash('comment-test-password', 4),
      role,
      isActive: true
    });
    createdUserIds.push(user._id);
    return user;
  }

  function tokenFor(user) {
    return jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '5m' });
  }

  function as(user, method, url) {
    return request(createApp())[method](url).set('Authorization', `Bearer ${tokenFor(user)}`);
  }

  async function createTicket(employee, title) {
    const response = await as(employee, 'post', '/api/tickets').send({
      title,
      description: 'A detailed report of the issue.',
      category: 'account_access',
      priority: 'high'
    });
    assert.equal(response.status, 201, response.body.error?.message);
    createdTicketIds.push(new mongoose.Types.ObjectId(response.body.data.ticket.id));
    return response.body.data.ticket;
  }

  async function assign(manager, ticket, agent) {
    return as(manager, 'patch', `/api/tickets/${ticket.ticketId}/assignee`)
      .send({ assigneeId: agent.id, expectedVersion: ticket.version });
  }

  try {
    validateDatabaseIsolation(testUri, process.env.MONGODB_URI);
    const isolatedFeatureDatabase = `${testDatabaseName}_phase6_comments`;
    await mongoose.connect(testUri, { dbName: isolatedFeatureDatabase });
    assert.equal(mongoose.connection.name.toLowerCase(), isolatedFeatureDatabase.toLowerCase());
    assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
    await User.ensureBootstrapAdminIndex();
    await User.init();
    await Ticket.ensureTicketIndexes();
    await TicketComment.ensureCommentIndexes();
    await Notification.ensureNotificationIndexes();
    await initializeDefaultPolicies();

    const employee = await createUser('employee', 'CommentOwner');
    const otherEmployee = await createUser('employee', 'CommentOther');
    const agent = await createUser('support_agent', 'CommentAgent');
    const nextAgent = await createUser('support_agent', 'CommentNextAgent');
    const manager = await createUser('support_manager', 'CommentManager');
    const administrator = await createUser('administrator', 'CommentAdmin');
    const ticket = await createTicket(employee, 'Comment and notification ticket');
    const assigned = await assign(manager, ticket, agent);
    assert.equal(assigned.status, 200);

    const employeeAssignmentNotifications = await as(employee, 'get', '/api/notifications');
    const agentAssignmentNotifications = await as(agent, 'get', '/api/notifications');
    assert.deepEqual(
      employeeAssignmentNotifications.body.data.notifications.map((item) => item.type),
      ['ticket_assigned']
    );
    assert.deepEqual(
      agentAssignmentNotifications.body.data.notifications.map((item) => item.type),
      ['ticket_assigned']
    );
    const employeeAssignmentId = employeeAssignmentNotifications.body.data.notifications[0].id;
    const agentAssignmentId = agentAssignmentNotifications.body.data.notifications[0].id;

    assert.equal((await as(otherEmployee, 'get', `/api/tickets/${ticket.ticketId}/comments`)).status, 404);
    assert.equal((await as(employee, 'post', `/api/tickets/${ticket.ticketId}/comments`)
      .send({ content: 'Employee cannot create an internal note.', visibility: 'internal' })).status, 403);
    assert.equal((await as(employee, 'post', `/api/tickets/${ticket.ticketId}/comments`)
      .send({ content: '   ', visibility: 'public' })).status, 400);
    assert.equal((await as(employee, 'post', `/api/tickets/${ticket.ticketId}/comments`)
      .send({ content: 'Valid', visibility: 'public', author: administrator.id })).status, 400);
    assert.equal((await as(employee, 'post', `/api/tickets/${ticket.ticketId}/comments`)
      .send({ content: 'x'.repeat(5001), visibility: 'public' })).status, 400);

    const assignedTicket = assigned.body.data.ticket;
    const started = await as(agent, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'in_progress', expectedVersion: assignedTicket.version });
    assert.equal(started.status, 200);
    const publicCommentRequest = as(employee, 'post', `/api/tickets/${ticket.ticketId}/comments`)
      .send({ content: 'The service is still unavailable.', visibility: 'public' });
    const originalUpdateOne = Notification.updateOne;
    const originalConsoleError = console.error;
    let injectedFailure = true;
    let deliveryDeferredLogged = false;
    console.error = (message) => {
      if (message === 'Comment notification delivery deferred:') deliveryDeferredLogged = true;
    };
    Notification.updateOne = async function updateOneWithInjectedFailure(...args) {
      if (injectedFailure) {
        injectedFailure = false;
        throw new Error('injected notification persistence failure');
      }
      return originalUpdateOne.apply(this, args);
    };
    let publicComment;
    try {
      publicComment = await publicCommentRequest;
    } finally {
      Notification.updateOne = originalUpdateOne;
      console.error = originalConsoleError;
    }
    assert.equal(publicComment.status, 201, 'comment persists even when its notification write fails');
    assert.equal(deliveryDeferredLogged, true);
    assert.equal(publicComment.body.data.comment.author.id, employee.id);
    assert.equal(publicComment.body.data.comment.content, 'The service is still unavailable.');

    const commentSource = await TicketComment.findById(publicComment.body.data.comment.id);
    assert.ok(commentSource.notificationIntent, 'failed delivery retains a retryable intent');
    const duplicateIntent = commentSource.notificationIntent.toObject();
    await scanPendingNotifications({ error() {} });
    assert.equal(
      await TicketComment.countDocuments({
        _id: commentSource._id,
        notificationIntent: { $exists: true }
      }),
      0,
      'successfully delivered intents are removed from source documents'
    );
    await TicketComment.updateOne(
      { _id: commentSource._id },
      { $set: { notificationIntent: duplicateIntent } }
    );
    await scanPendingNotifications({ error() {} });
    assert.equal(
      await Notification.countDocuments({
        recipient: agent._id,
        eventKey: duplicateIntent.eventKey
      }),
      1,
      'a retried event key does not create duplicate recipient notifications'
    );

    const publicComments = await as(employee, 'get', `/api/tickets/${ticket.ticketId}/comments?page=1&limit=1`);
    assert.equal(publicComments.status, 200);
    assert.equal(publicComments.body.data.pagination.total, 1);
    assert.equal(publicComments.body.data.comments[0].content, 'The service is still unavailable.');
    assert.equal(JSON.stringify(publicComments.body).includes('notificationIntent'), false);

    const internalNote = await as(agent, 'post', `/api/tickets/${ticket.ticketId}/comments`)
      .send({ content: 'Investigating a restricted account detail.', visibility: 'internal' });
    assert.equal(internalNote.status, 201);
    const employeeComments = await as(employee, 'get', `/api/tickets/${ticket.ticketId}/comments`);
    assert.equal(employeeComments.body.data.pagination.total, 1);
    assert.equal(JSON.stringify(employeeComments.body).includes('restricted account detail'), false);
    const employeeNotifications = await as(employee, 'get', '/api/notifications');
    assert.equal(JSON.stringify(employeeNotifications.body).includes('internal_note'), false);
    assert.equal(JSON.stringify(employeeNotifications.body).includes('restricted account detail'), false);
    assert.equal((await as(employee, 'get', '/api/notifications/unread-count'))
      .body.data.unreadCount, 2);

    const agentComments = await as(agent, 'get', `/api/tickets/${ticket.ticketId}/comments`);
    assert.equal(agentComments.body.data.pagination.total, 2);
    assert.equal(agentComments.body.data.comments[1].visibility, 'internal');
    const managerNotifications = await as(manager, 'get', '/api/notifications');
    const internalNoteNotification = managerNotifications.body.data.notifications
      .find((item) => item.type === 'internal_note');
    assert.ok(internalNoteNotification);
    assert.equal(internalNoteNotification.message.includes('restricted account detail'), false);
    assert.equal((await as(agent, 'get', '/api/notifications/unread-count'))
      .body.data.unreadCount, 2, 'the author is excluded from their own internal-note notification');

    const ownNotification = await as(employee, 'patch', `/api/notifications/${employeeAssignmentId}/read`);
    assert.equal(ownNotification.status, 200);
    assert.equal(ownNotification.body.data.notification.isRead, true);
    assert.equal((await as(employee, 'patch', `/api/notifications/${employeeAssignmentId}/read`)).status, 200);
    assert.equal((await as(manager, 'patch', `/api/notifications/${employeeAssignmentId}/read`)).status, 404);
    assert.equal((await as(employee, 'get', '/api/notifications?page=1&limit=101')).status, 400);
    assert.equal((await as(employee, 'get', '/api/notifications?unexpected=yes')).status, 400);
    const markAll = await as(employee, 'patch', '/api/notifications/read-all');
    assert.equal(markAll.status, 200);
    assert.equal((await as(employee, 'get', '/api/notifications/unread-count'))
      .body.data.unreadCount, 0);

    const delayedIntent = createNotificationIntent({
      eventKey: `delayed-internal-test:${ticket.id}`,
      type: 'internal_note',
      message: `An internal note was added to ticket ${ticket.ticketId}.`,
      audienceRoles: ['administrator', 'support_manager', 'support_agent'],
      excludedUserId: manager._id,
      createdAt: new Date()
    });
    await TicketComment.create({
      ticket: new mongoose.Types.ObjectId(ticket.id),
      author: manager._id,
      content: 'Delayed internal note for dispatcher authorization regression.',
      visibility: 'internal',
      createdAt: delayedIntent.createdAt,
      notificationIntent: delayedIntent
    });
    const reassigned = await assign(manager, started.body.data.ticket, nextAgent);
    assert.equal(reassigned.status, 200);
    await scanPendingNotifications({ error() {} });
    const formerAgentNotifications = await as(agent, 'get', '/api/notifications');
    assert.equal(formerAgentNotifications.status, 200);
    assert.equal(formerAgentNotifications.body.data.pagination.total, 0);
    assert.equal((await as(agent, 'get', '/api/notifications/unread-count'))
      .body.data.unreadCount, 0);
    assert.equal((await as(agent, 'patch', `/api/notifications/${agentAssignmentId}/read`)).status, 404);

    const nextAgentNotifications = await as(nextAgent, 'get', '/api/notifications');
    const nextAgentInternalNotification = nextAgentNotifications.body.data.notifications
      .find((item) => item.type === 'internal_note');
    assert.ok(nextAgentInternalNotification);
    assert.equal(nextAgentInternalNotification.message.includes('Delayed internal note'), false);
    assert.equal(
      await Notification.countDocuments({
        recipient: agent._id,
        eventKey: delayedIntent.eventKey
      }),
      0,
      'a delayed internal-note intent does not notify the former assignee'
    );
    assert.equal(
      await Notification.countDocuments({
        recipient: nextAgent._id,
        eventKey: delayedIntent.eventKey
      }),
      1,
      'a delayed internal-note intent is delivered to the current assignee'
    );
    const nextAgentAssignmentId = nextAgentNotifications.body.data.notifications
      .find((item) => item.type === 'ticket_reassigned').id;

    const roleChangeIntent = createNotificationIntent({
      eventKey: `delayed-role-change-test:${ticket.id}`,
      type: 'internal_note',
      message: `An internal note was added to ticket ${ticket.ticketId}.`,
      audienceRoles: ['administrator', 'support_manager', 'support_agent'],
      excludedUserId: manager._id,
      createdAt: new Date()
    });
    await TicketComment.create({
      ticket: new mongoose.Types.ObjectId(ticket.id),
      author: manager._id,
      content: 'Delayed internal note for role-change authorization regression.',
      visibility: 'internal',
      createdAt: roleChangeIntent.createdAt,
      notificationIntent: roleChangeIntent
    });
    await User.updateOne({ _id: manager._id }, { $set: { role: 'employee' } });
    assert.equal((await as(manager, 'get', '/api/notifications/unread-count'))
      .body.data.unreadCount, 0, 'role changes immediately remove notifications from the accessible set');
    assert.equal((await as(manager, 'patch', `/api/notifications/${internalNoteNotification.id}/read`)).status, 404);
    await User.updateOne({ _id: nextAgent._id }, { $set: { role: 'employee' } });
    await scanPendingNotifications({ error() {} });
    assert.equal(
      await Notification.countDocuments({
        recipient: nextAgent._id,
        eventKey: roleChangeIntent.eventKey
      }),
      0,
      'a delayed internal-note intent excludes recipients whose support role changed'
    );
    assert.equal((await as(nextAgent, 'get', '/api/notifications')).body.data.pagination.total, 0);
    assert.equal((await as(nextAgent, 'patch', `/api/notifications/${nextAgentAssignmentId}/read`)).status, 404);
    await User.updateOne({ _id: nextAgent._id }, { $set: { isActive: false } });
    assert.equal((await as(nextAgent, 'get', '/api/notifications')).status, 401);

    const finishedWork = await as(administrator, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'in_progress', expectedVersion: reassigned.body.data.ticket.version });
    assert.equal(finishedWork.status, 200);
    const resolved = await as(administrator, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'resolved', expectedVersion: finishedWork.body.data.ticket.version });
    assert.equal(resolved.status, 200);
    const closed = await as(administrator, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'closed', expectedVersion: resolved.body.data.ticket.version });
    assert.equal(closed.status, 200);
    assert.equal((await as(employee, 'post', `/api/tickets/${ticket.ticketId}/comments`)
      .send({ content: 'Cannot comment after close.', visibility: 'public' })).status, 409);

  } finally {
    await Notification.deleteMany({
      $or: [
        { recipient: { $in: createdUserIds } },
        { ticket: { $in: createdTicketIds } }
      ]
    });
    await TicketComment.deleteMany({ ticket: { $in: createdTicketIds } });
    await Ticket.deleteMany({ _id: { $in: createdTicketIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
    await mongoose.disconnect();
  }
});
