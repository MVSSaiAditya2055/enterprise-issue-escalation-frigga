const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const test = require('node:test');
const request = require('supertest');
const createApp = require('../src/app');
const AuditLog = require('../src/models/AuditLog');
const SlaPolicy = require('../src/models/SlaPolicy');
const Ticket = require('../src/models/Ticket');
const TicketComment = require('../src/models/TicketComment');
const User = require('../src/models/User');
const { initializeDefaultPolicies } = require('../src/services/slaPolicyService');
const { dispatchTicketAuditIntents } = require('../src/services/auditService');
const {
  developmentDatabaseName,
  enabled,
  testDatabaseName,
  testUri,
  validateDatabaseIsolation
} = require('../src/utils/testDatabaseIsolation');

test('audit API records safe events, filters pages, and restricts access to administrators', {
  skip: !enabled && 'Set an isolated MONGODB_TEST_URI to run MongoDB-backed audit tests.'
}, async () => {
  const createdUserIds = [];
  const createdTicketIds = [];
  const createdCommentIds = [];
  const createdAuditKeys = [];
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && secret.length >= 32, 'JWT_SECRET must be configured for database-backed audit tests.');
  const isolatedAuditDatabase = `${testDatabaseName}_phase8_audit_${process.pid}_${Date.now()}`;

  async function createUser(role, name) {
    const user = await User.create({
      name,
      email: `${name.toLowerCase()}-${unique}@example.test`,
      passwordHash: await bcrypt.hash('audit-test-password', 4),
      role,
      isActive: true
    });
    createdUserIds.push(user._id);
    return user;
  }

  function auth(user) {
    return `Bearer ${jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: '5m' })}`;
  }

  function as(user, method, url) {
    return request(app)[method](url).set('Authorization', auth(user));
  }

  let app;
  try {
    validateDatabaseIsolation(testUri, process.env.MONGODB_URI);
    await mongoose.connect(testUri, { dbName: isolatedAuditDatabase });
    assert.equal(mongoose.connection.name.toLowerCase(), isolatedAuditDatabase.toLowerCase());
    assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
    await User.ensureAuditIntentIndexes();
    await User.init();
    await Ticket.ensureTicketIndexes();
    await TicketComment.ensureCommentIndexes();
    await AuditLog.ensureAuditIndexes();
    await initializeDefaultPolicies();
    const originalAuditCreate = AuditLog.create;
    let failFirstTicketAuditWrite = true;
    AuditLog.create = async function failOnceForTicketCreation(document, ...args) {
      if (failFirstTicketAuditWrite && document.action === 'ticket.created') {
        failFirstTicketAuditWrite = false;
        throw new Error('injected audit persistence failure');
      }
      return originalAuditCreate.call(this, document, ...args);
    };

    const admin = await createUser('administrator', 'AuditAdmin');
    const employee = await createUser('employee', 'AuditEmployee');
    const manager = await createUser('support_manager', 'AuditManager');
    const firstAgent = await createUser('support_agent', 'AuditAgentOne');
    const secondAgent = await createUser('support_agent', 'AuditAgentTwo');
    app = createApp();

    assert.equal((await request(app).get('/api/admin/audit-logs')).status, 401);
    assert.equal((await as(employee, 'get', '/api/admin/audit-logs')).status, 403);
    assert.equal((await as(manager, 'get', '/api/admin/audit-logs')).status, 403);

    const ticketDescription = `AUDIT-PRIVATE-TICKET-${unique}`;
    let created;
    try {
      created = await as(employee, 'post', '/api/tickets').send({
        title: 'Audit test ticket',
        description: ticketDescription,
        category: 'software',
        priority: 'low'
      });
    } finally {
      AuditLog.create = originalAuditCreate;
    }
    assert.equal(created.status, 201, created.body.error?.message);
    const ticket = created.body.data.ticket;
    const ticketObjectId = new mongoose.Types.ObjectId(ticket.id);
    createdTicketIds.push(ticketObjectId);
    assert.equal(JSON.stringify(created.body).includes('auditIntent'), false);
    const pendingTicket = await Ticket.findById(ticketObjectId);
    assert.ok(pendingTicket.activities[0].auditIntent, 'audit intent survives an insert failure');
    const originalTicketUpdateOne = Ticket.updateOne;
    let failIntentCleanup = true;
    Ticket.updateOne = async function failOnceDuringAuditCleanup(filter, update, ...args) {
      if (failIntentCleanup && update.$unset?.['activities.$[activity].auditIntent']) {
        failIntentCleanup = false;
        throw new Error('injected audit intent cleanup failure');
      }
      return originalTicketUpdateOne.call(this, filter, update, ...args);
    };
    try {
      await dispatchTicketAuditIntents(ticketObjectId);
    } finally {
      Ticket.updateOne = originalTicketUpdateOne;
    }
    await dispatchTicketAuditIntents(ticketObjectId);
    assert.equal(await AuditLog.countDocuments({
      action: 'ticket.created',
      resourceId: ticket.ticketId
    }), 1, 'retry after a completed insert does not duplicate the audit event');
    const persistedTicket = await Ticket.findById(ticketObjectId);
    assert.equal(persistedTicket.activities[0].auditIntent, undefined);

    const contentUpdate = await as(employee, 'patch', `/api/tickets/${ticket.ticketId}`).send({
      title: 'Audit test ticket updated',
      description: `${ticketDescription}-UPDATED`,
      priority: 'high',
      expectedVersion: ticket.version
    });
    assert.equal(contentUpdate.status, 200, contentUpdate.body.error?.message);
    assert.equal(JSON.stringify(contentUpdate.body).includes('auditIntent'), false);

    const assignedTicket = await as(manager, 'patch', `/api/tickets/${ticket.ticketId}/assignee`).send({
      assigneeId: firstAgent.id,
      expectedVersion: contentUpdate.body.data.ticket.version
    });
    assert.equal(assignedTicket.status, 200, assignedTicket.body.error?.message);
    const reassignedTicket = await as(manager, 'patch', `/api/tickets/${ticket.ticketId}/assignee`).send({
      assigneeId: secondAgent.id,
      expectedVersion: assignedTicket.body.data.ticket.version
    });
    assert.equal(reassignedTicket.status, 200, reassignedTicket.body.error?.message);
    const internalNoteText = `AUDIT-PRIVATE-INTERNAL-${unique}`;
    const internalNote = await as(manager, 'post', `/api/tickets/${ticket.ticketId}/comments`).send({
      content: internalNoteText,
      visibility: 'internal'
    });
    assert.equal(internalNote.status, 201, internalNote.body.error?.message);
    createdCommentIds.push(new mongoose.Types.ObjectId(internalNote.body.data.comment.id));
    const publicCommentText = `AUDIT-PRIVATE-COMMENT-${unique}`;
    const commentResponse = await as(employee, 'post', `/api/tickets/${ticket.ticketId}/comments`).send({
      content: publicCommentText,
      visibility: 'public'
    });
    assert.equal(commentResponse.status, 201, commentResponse.body.error?.message);
    createdCommentIds.push(new mongoose.Types.ObjectId(commentResponse.body.data.comment.id));
    assert.equal(JSON.stringify(commentResponse.body).includes('auditIntent'), false);

    const startedTicket = await as(secondAgent, 'patch', `/api/tickets/${ticket.ticketId}/status`).send({
      status: 'in_progress',
      expectedVersion: reassignedTicket.body.data.ticket.version
    });
    assert.equal(startedTicket.status, 200, startedTicket.body.error?.message);
    const resolvedTicket = await as(secondAgent, 'patch', `/api/tickets/${ticket.ticketId}/status`).send({
      status: 'resolved',
      expectedVersion: startedTicket.body.data.ticket.version
    });
    assert.equal(resolvedTicket.status, 200, resolvedTicket.body.error?.message);
    const reopenedTicket = await as(admin, 'patch', `/api/tickets/${ticket.ticketId}/status`).send({
      status: 'in_progress',
      expectedVersion: resolvedTicket.body.data.ticket.version
    });
    assert.equal(reopenedTicket.status, 200, reopenedTicket.body.error?.message);
    const closedResolution = await as(secondAgent, 'patch', `/api/tickets/${ticket.ticketId}/status`).send({
      status: 'resolved',
      expectedVersion: reopenedTicket.body.data.ticket.version
    });
    assert.equal(closedResolution.status, 200, closedResolution.body.error?.message);
    const closedTicket = await as(admin, 'patch', `/api/tickets/${ticket.ticketId}/status`).send({
      status: 'closed',
      expectedVersion: closedResolution.body.data.ticket.version
    });
    assert.equal(closedTicket.status, 200, closedTicket.body.error?.message);

    const concurrentTicketResponse = await as(employee, 'post', '/api/tickets').send({
      title: 'Concurrent audit test ticket',
      description: 'Concurrency testing detail.',
      category: 'software',
      priority: 'low'
    });
    assert.equal(concurrentTicketResponse.status, 201);
    const concurrentTicket = concurrentTicketResponse.body.data.ticket;
    const concurrentTicketObjectId = new mongoose.Types.ObjectId(concurrentTicket.id);
    createdTicketIds.push(concurrentTicketObjectId);
    const concurrentUpdates = await Promise.all(['medium', 'urgent'].map((priority) => (
      as(employee, 'patch', `/api/tickets/${concurrentTicket.ticketId}`)
        .send({ priority, expectedVersion: concurrentTicket.version })
    )));
    assert.deepEqual(concurrentUpdates.map((response) => response.status).sort(), [200, 409]);
    const storedConcurrentTicket = await Ticket.findById(concurrentTicketObjectId);
    const concurrentAuditEvent = await AuditLog.findOne({
      action: 'ticket.content_updated',
      resourceId: concurrentTicket.ticketId
    });
    assert.equal(concurrentAuditEvent.changes[0].previous, 'low');
    assert.equal(concurrentAuditEvent.changes[0].next, storedConcurrentTicket.priority);

    const originalAuthAuditCreate = AuditLog.create;
    AuditLog.create = async function failAuthenticationAudit() {
      throw new Error('injected authentication audit failure');
    };
    let failedLoginDespiteAuditFailure;
    try {
      failedLoginDespiteAuditFailure = await request(app).post('/api/auth/login').send({
        email: `failed-login-persistence-${unique}@example.test`,
        password: 'audit-test-password'
      });
    } finally {
      AuditLog.create = originalAuthAuditCreate;
    }
    assert.equal(failedLoginDespiteAuditFailure.status, 401);

    const beforeFailedLogin = new Date();
    const failedLoginResponse = await request(app).post('/api/auth/login').send({
      email: `failed-login-${unique}@example.test`,
      password: 'audit-test-password'
    });
    assert.equal(failedLoginResponse.status, 401);
    const failedLoginEvent = await AuditLog.findOne({
      action: 'auth.login.failed',
      occurredAt: { $gte: beforeFailedLogin }
    }).sort({ occurredAt: -1 });
    assert.ok(failedLoginEvent);
    assert.equal(failedLoginEvent.actorId, null);
    assert.equal(JSON.stringify(failedLoginEvent).includes(`failed-login-${unique}`), false);
    const successfulLoginResponse = await request(app).post('/api/auth/login').send({
      email: employee.email,
      password: 'audit-test-password'
    });
    assert.equal(successfulLoginResponse.status, 200);
    const successfulLoginEvent = await AuditLog.findOne({
      action: 'auth.login.succeeded',
      actorId: employee._id.toString()
    }).sort({ occurredAt: -1 });
    assert.ok(successfulLoginEvent);
    assert.equal(JSON.stringify(successfulLoginResponse.body).includes('auditIntent'), false);

    const registrationPassword = `registration-secret-${unique}`;
    const registrationResponse = await request(app).post('/api/auth/register').send({
      name: 'AuditRegistered',
      email: `registered-${unique}@example.test`,
      password: registrationPassword
    });
    assert.equal(registrationResponse.status, 201);
    const registeredUserId = new mongoose.Types.ObjectId(registrationResponse.body.data.user.id);
    createdUserIds.push(registeredUserId);
    assert.equal(JSON.stringify(registrationResponse.body).includes('auditIntent'), false);
    const registrationEvent = await AuditLog.findOne({
      action: 'user.registered',
      resourceId: registeredUserId.toString()
    });
    assert.ok(registrationEvent);
    assert.equal(JSON.stringify(registrationEvent).includes(registrationPassword), false);

    const lowPolicy = await SlaPolicy.findOne({ priority: 'low' });
    const policyUpdate = await as(admin, 'patch', '/api/admin/sla-policies/low').send({
      responseTimeMinutes: lowPolicy.responseTimeMinutes + 1,
      resolutionTimeMinutes: lowPolicy.resolutionTimeMinutes + 1,
      expectedVersion: lowPolicy.__v
    });
    assert.equal(policyUpdate.status, 200, policyUpdate.body.error?.message);
    assert.equal(JSON.stringify(policyUpdate.body).includes('auditIntent'), false);

    const provisioned = await as(admin, 'post', '/api/admin/users').send({
      name: 'AuditProvisioned',
      email: `provisioned-${unique}@example.test`,
      password: 'audit-test-password',
      role: 'support_agent'
    });
    assert.equal(provisioned.status, 201, provisioned.body.error?.message);
    const provisionedId = new mongoose.Types.ObjectId(provisioned.body.data.user.id);
    createdUserIds.push(provisionedId);
    assert.equal(JSON.stringify(provisioned.body).includes('auditIntent'), false);
    const roleUpdate = await as(admin, 'patch', `/api/admin/users/${provisionedId}`).send({
      role: 'support_manager'
    });
    assert.equal(roleUpdate.status, 200, roleUpdate.body.error?.message);
    const deactivated = await as(admin, 'patch', `/api/admin/users/${provisionedId}`).send({
      isActive: false
    });
    assert.equal(deactivated.status, 200, deactivated.body.error?.message);
    const activated = await as(admin, 'patch', `/api/admin/users/${provisionedId}`).send({
      isActive: true
    });
    assert.equal(activated.status, 200, activated.body.error?.message);

    const ticketEvents = await AuditLog.find({ resourceId: ticket.ticketId })
      .sort({ occurredAt: -1, _id: -1 });
    const contentEvent = ticketEvents.find((event) => event.action === 'ticket.content_updated');
    assert.ok(contentEvent);
    assert.deepEqual(contentEvent.changedFields, ['title', 'description', 'priority']);
    assert.deepEqual(contentEvent.toObject().changes, [
      { field: 'priority', previous: 'low', next: 'high' }
    ]);
    assert.ok(ticketEvents.some((event) => event.action === 'ticket.created'));
    for (const action of [
      'ticket.assigned',
      'ticket.reassigned',
      'ticket.status_changed',
      'ticket.reopened',
      'ticket.closed'
    ]) {
      assert.ok(ticketEvents.some((event) => event.action === action), `missing ${action} audit event`);
    }

    const commentEvent = await AuditLog.findOne({
      action: 'comment.public_created',
      resourceType: 'comment',
      resourceId: commentResponse.body.data.comment.id
    });
    assert.ok(commentEvent);
    assert.ok(await AuditLog.exists({
      action: 'comment.internal_note_created',
      resourceType: 'comment',
      resourceId: internalNote.body.data.comment.id
    }));
    const policyEvent = await AuditLog.findOne({
      action: 'sla.policy_updated',
      resourceId: lowPolicy.priority
    });
    assert.ok(policyEvent);
    assert.deepEqual(policyEvent.toObject().changes, [
      { field: 'responseTimeMinutes', previous: lowPolicy.responseTimeMinutes, next: lowPolicy.responseTimeMinutes + 1 },
      { field: 'resolutionTimeMinutes', previous: lowPolicy.resolutionTimeMinutes, next: lowPolicy.resolutionTimeMinutes + 1 }
    ]);
    const userEvents = await AuditLog.find({ resourceId: provisionedId.toString() });
    assert.ok(userEvents.some((event) => event.action === 'admin.user.created'));
    assert.deepEqual(
      userEvents.find((event) => event.action === 'admin.user.role_changed').toObject().changes,
      [{ field: 'role', previous: 'support_agent', next: 'support_manager' }]
    );
    assert.deepEqual(
      userEvents.find((event) => event.action === 'admin.user.deactivated').toObject().changes,
      [{ field: 'isActive', previous: true, next: false }]
    );
    assert.deepEqual(
      userEvents.find((event) => event.action === 'admin.user.activated').toObject().changes,
      [{ field: 'isActive', previous: false, next: true }]
    );

    const allSafeRecords = await AuditLog.find({
      $or: [
        { resourceId: ticket.ticketId },
        { resourceId: commentResponse.body.data.comment.id },
        { resourceId: internalNote.body.data.comment.id },
        { resourceId: lowPolicy.priority },
        { resourceId: provisionedId.toString() },
        { resourceId: registeredUserId.toString() },
        { action: 'auth.login.succeeded', actorId: employee._id.toString() },
        { action: 'auth.login.failed', occurredAt: { $gte: beforeFailedLogin } }
      ]
    });
    const serialized = JSON.stringify(allSafeRecords);
    for (const forbiddenValue of [
      ticketDescription,
      `${ticketDescription}-UPDATED`,
      publicCommentText,
      internalNoteText,
      registrationPassword,
      'audit-test-password',
      secret
    ]) {
      assert.equal(serialized.includes(forbiddenValue), false);
    }

    const filteredPage = await as(admin, 'get', '/api/admin/audit-logs').query({
      action: 'ticket.content_updated',
      resourceType: 'ticket',
      resourceId: ticket.ticketId,
      page: 1,
      limit: 1
    });
    assert.equal(filteredPage.status, 200, filteredPage.body.error?.message);
    assert.equal(filteredPage.body.data.auditRecords.length, 1);
    assert.equal(filteredPage.body.data.pagination.total, 1);
    assert.equal(filteredPage.body.data.auditRecords[0].action, 'ticket.content_updated');
    assert.equal(Object.hasOwn(filteredPage.body.data.auditRecords[0], 'eventKey'), false);
    assert.deepEqual(filteredPage.body.data.auditRecords[0].changes, [
      { field: 'priority', previous: 'low', next: 'high' }
    ]);

    const orderedPage = await as(admin, 'get', '/api/admin/audit-logs').query({
      resourceType: 'ticket',
      resourceId: ticket.ticketId,
      page: 1,
      limit: 2
    });
    assert.equal(orderedPage.status, 200);
    assert.deepEqual(orderedPage.body.data.auditRecords.map(({ id }) => id), ticketEvents.slice(0, 2).map(({ id }) => id));
    const secondPage = await as(admin, 'get', '/api/admin/audit-logs').query({
      resourceType: 'ticket',
      resourceId: ticket.ticketId,
      page: 2,
      limit: 2
    });
    assert.equal(secondPage.status, 200);
    assert.equal(secondPage.body.data.pagination.total, orderedPage.body.data.pagination.total);
    assert.deepEqual(secondPage.body.data.auditRecords.map(({ id }) => id), ticketEvents.slice(2, 4).map(({ id }) => id));

    const today = new Date().toISOString().slice(0, 10);
    const actorDateFilter = await as(admin, 'get', '/api/admin/audit-logs').query({
      resourceType: 'ticket',
      actorId: employee.id,
      from: today,
      to: today,
      page: 1,
      limit: 100
    });
    assert.equal(actorDateFilter.status, 200);
    assert.ok(actorDateFilter.body.data.auditRecords.length > 0);
    assert.ok(actorDateFilter.body.data.auditRecords.every((record) => record.actorId === employee.id));

    const allRecords = await AuditLog.find().select('eventKey');
    createdAuditKeys.push(...allRecords.map(({ eventKey }) => eventKey));
  } finally {
    try {
      if (mongoose.connection.readyState === 1) {
        assert.equal(mongoose.connection.name.toLowerCase(), isolatedAuditDatabase.toLowerCase());
        assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
        if (createdAuditKeys.length) await AuditLog.deleteMany({ eventKey: { $in: createdAuditKeys } });
        if (createdCommentIds.length) await TicketComment.deleteMany({ _id: { $in: createdCommentIds } });
        if (createdTicketIds.length) await Ticket.deleteMany({ _id: { $in: createdTicketIds } });
        if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
        await SlaPolicy.deleteMany({});
        await AuditLog.deleteMany({});
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});
