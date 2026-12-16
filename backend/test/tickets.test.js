const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const test = require('node:test');
const request = require('supertest');
const createApp = require('../src/app');
const Notification = require('../src/models/Notification');
const Ticket = require('../src/models/Ticket');
const User = require('../src/models/User');
const { initializeDefaultPolicies } = require('../src/services/slaPolicyService');
const {
  developmentDatabaseName,
  enabled,
  testDatabaseName,
  testUri,
  validateDatabaseIsolation
} = require('../src/utils/testDatabaseIsolation');

test('ticket assignment, lifecycle, history, and version checks respect roles', {
  skip: !enabled && 'Set an isolated MONGODB_TEST_URI to run MongoDB-backed ticket API tests.'
}, async () => {
  const createdUserIds = [];
  const createdTicketIds = [];
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const isolatedTicketDatabase = `${testDatabaseName}_tickets_${process.pid}_${Date.now()}`;
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && secret.length >= 32, 'JWT_SECRET must be configured for database-backed ticket tests.');

  async function createUser(role, name, isActive = true) {
    const user = await User.create({
      name,
      email: `${name.toLowerCase()}-${unique}@example.test`,
      passwordHash: await bcrypt.hash('ticket-test-password', 4),
      role,
      isActive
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

  async function createTicket(user, title) {
    const response = await as(user, 'post', '/api/tickets').send({
      title,
      description: 'A detailed report of the issue.',
      category: 'account_access',
      priority: 'high'
    });
    assert.equal(response.status, 201, response.body.error?.message);
    createdTicketIds.push(new mongoose.Types.ObjectId(response.body.data.ticket.id));
    return response.body.data.ticket;
  }

  async function assign(user, ticket, assignee) {
    return as(user, 'patch', `/api/tickets/${ticket.ticketId}/assignee`)
      .send({ assigneeId: assignee.id, expectedVersion: ticket.version });
  }

  try {
    validateDatabaseIsolation(testUri, process.env.MONGODB_URI);
    await mongoose.connect(testUri, { dbName: isolatedTicketDatabase });
    assert.equal(mongoose.connection.name.toLowerCase(), isolatedTicketDatabase.toLowerCase());
    assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
    await User.ensureBootstrapAdminIndex();
    await User.init();
    await Ticket.ensureTicketIndexes();
    await initializeDefaultPolicies();

    const employee = await createUser('employee', 'TicketEmployee');
    const otherEmployee = await createUser('employee', 'OtherTicketEmployee');
    const agent = await createUser('support_agent', 'TicketAgent');
    const secondAgent = await createUser('support_agent', 'SecondTicketAgent');
    const retiringAgent = await createUser('support_agent', 'RetiringTicketAgent');
    const inactiveAgent = await createUser('support_agent', 'InactiveTicketAgent', false);
    const manager = await createUser('support_manager', 'TicketManager');
    const administrator = await createUser('administrator', 'TicketAdmin');
    const app = createApp();

    assert.equal((await request(app).get('/api/tickets')).status, 401);
    assert.equal((await as(employee, 'get', '/api/tickets/eligible-assignees')).status, 403);
    assert.equal((await as(agent, 'get', '/api/tickets/eligible-assignees')).status, 403);
    const eligible = await as(manager, 'get', '/api/tickets/eligible-assignees?page=1&limit=100');
    assert.equal(eligible.status, 200);
    assert.deepEqual(
      eligible.body.data.agents.map((candidate) => candidate.id).sort(),
      [agent.id, secondAgent.id, retiringAgent.id].sort()
    );
    assert.equal(JSON.stringify(eligible.body).includes('passwordHash'), false);

    const ticket = await createTicket(employee, 'Assignment lifecycle ticket');
    assert.equal(ticket.status, 'open');
    assert.equal(ticket.version, 0);
    assert.deepEqual(ticket.activities.map((event) => event.eventType), ['ticket_created']);
    assert.equal(ticket.activities[0].actor.id, employee.id);
    const combinedSearch = await as(employee, 'get', '/api/tickets').query({
      search: 'Assignment lifecycle',
      status: 'open',
      priority: 'high',
      category: 'account_access',
      sortBy: 'updatedAt',
      sortOrder: 'desc'
    });
    assert.equal(combinedSearch.status, 200);
    assert.equal(combinedSearch.body.data.pagination.total, 1);
    assert.equal(combinedSearch.body.data.tickets[0].ticketId, ticket.ticketId);
    assert.equal(combinedSearch.body.data.tickets[0].createdBy.id, employee.id);
    assert.equal(Object.hasOwn(combinedSearch.body.data.tickets[0], 'activities'), false);
    const publicIdSearch = await as(employee, 'get', '/api/tickets').query({ search: ticket.ticketId });
    const descriptionSearch = await as(employee, 'get', '/api/tickets').query({ search: 'detailed report' });
    assert.equal(publicIdSearch.body.data.pagination.total, 1);
    assert.equal(publicIdSearch.body.data.tickets[0].ticketId, ticket.ticketId);
    assert.ok(descriptionSearch.body.data.tickets.some((item) => item.ticketId === ticket.ticketId));
    assert.equal((await as(employee, 'get', '/api/tickets').query({ assignee: 'unassigned' })).status, 403);
    assert.equal((await as(employee, 'get', '/api/tickets').query({ status: 'not-a-status' })).status, 400);
    const unassignedFilter = await as(manager, 'get', '/api/tickets').query({
      search: 'Assignment lifecycle',
      assignee: 'unassigned'
    });
    assert.equal(unassignedFilter.body.data.pagination.total, 1);
    const managerFilterOptions = await as(manager, 'get', '/api/tickets/filter-options');
    assert.equal(managerFilterOptions.status, 200);
    assert.ok(managerFilterOptions.body.data.assignees.some((option) => option.id === 'unassigned'));
    assert.equal(
      managerFilterOptions.body.data.assignees.some((option) => (
        Object.keys(option).some((key) => !['id', 'name', 'isActive'].includes(key))
      )),
      false
    );
    const employeeFilterOptions = await as(employee, 'get', '/api/tickets/filter-options');
    assert.equal(employeeFilterOptions.status, 200);
    assert.deepEqual(employeeFilterOptions.body.data.assignees, []);

    const literalSearchTicket = await createTicket(employee, 'Literal [filter] ($1) search');
    const literalSearch = await as(employee, 'get', '/api/tickets').query({
      search: '[filter] ($1)',
      status: 'open',
      priority: 'high',
      category: 'account_access'
    });
    assert.equal(literalSearch.status, 200);
    assert.equal(literalSearch.body.data.pagination.total, 1);
    assert.equal(literalSearch.body.data.tickets[0].ticketId, literalSearchTicket.ticketId);
    const hiddenSearch = await as(otherEmployee, 'get', '/api/tickets').query({
      search: '[filter] ($1)'
    });
    assert.equal(hiddenSearch.status, 200);
    assert.equal(hiddenSearch.body.data.pagination.total, 0);

    const severityTickets = [];
    for (const priority of ['low', 'medium', 'high', 'urgent']) {
      const priorityTicket = await createTicket(employee, `Severity probe ${priority}`);
      const updatedPriority = await as(employee, 'patch', `/api/tickets/${priorityTicket.ticketId}`)
        .send({ priority, expectedVersion: priorityTicket.version });
      assert.equal(updatedPriority.status, 200);
      severityTickets.push({ priority, ticketId: priorityTicket.ticketId });
    }
    const severityList = await as(employee, 'get', '/api/tickets').query({
      search: 'Severity probe',
      sortBy: 'priority',
      sortOrder: 'desc'
    });
    assert.deepEqual(
      severityList.body.data.tickets.map((item) => item.priority),
      ['urgent', 'high', 'medium', 'low']
    );
    const severityPages = await Promise.all([1, 2].map((page) => (
      as(employee, 'get', '/api/tickets').query({
        search: 'Severity probe',
        sortBy: 'priority',
        sortOrder: 'desc',
        page,
        limit: 2
      })
    )));
    assert.deepEqual(
      severityPages.flatMap((response) => response.body.data.tickets.map((item) => item.ticketId)),
      severityList.body.data.tickets.map((item) => item.ticketId)
    );
    assert.deepEqual(severityTickets.map(({ priority }) => priority), ['low', 'medium', 'high', 'urgent']);
    assert.equal((await as(agent, 'get', `/api/tickets/${ticket.ticketId}`)).status, 404);
    assert.equal((await as(otherEmployee, 'get', `/api/tickets/${ticket.ticketId}`)).status, 404);

    const concurrentCreations = await Promise.all(
      Array.from({ length: 8 }, (_, index) => createTicket(employee, `Concurrent create ${index}`))
    );
    assert.equal(new Set(concurrentCreations.map((item) => item.ticketId)).size, concurrentCreations.length);
    assert.ok(concurrentCreations.every((item) => item.status === 'open' && item.activities.length === 1));

    const protectedAssignment = await as(manager, 'patch', `/api/tickets/${ticket.ticketId}/assignee`)
      .send({ assigneeId: agent.id, expectedVersion: 0, activities: [] });
    assert.equal(protectedAssignment.status, 400);
    assert.equal((await assign(employee, ticket, agent)).status, 403);
    assert.equal((await assign(agent, ticket, secondAgent)).status, 403);
    assert.equal((await as(manager, 'patch', `/api/tickets/${ticket.ticketId}/assignee`)
      .send({ assigneeId: 'not-an-id', expectedVersion: 0 })).status, 400);
    assert.equal((await assign(manager, ticket, inactiveAgent)).status, 409);
    assert.equal((await assign(manager, ticket, manager)).status, 409);
    assert.equal((await as(manager, 'patch', `/api/tickets/${ticket.ticketId}/assignee`)
      .send({ assigneeId: new mongoose.Types.ObjectId().toString(), expectedVersion: 0 })).status, 409);

    const assigned = await assign(manager, ticket, agent);
    assert.equal(assigned.status, 200);
    assert.equal(assigned.body.data.ticket.status, 'assigned');
    assert.equal(assigned.body.data.ticket.version, 1);
    assert.equal(assigned.body.data.ticket.assignee.id, agent.id);
    assert.deepEqual(
      assigned.body.data.ticket.activities.slice(-2).map((event) => event.eventType),
      ['assigned', 'status_changed']
    );
    assert.equal(
      assigned.body.data.ticket.activities.at(-2).changes[0].next.id,
      agent.id
    );
    assert.equal(JSON.stringify(assigned.body).includes('passwordHash'), false);
    const assignedFilter = await as(manager, 'get', '/api/tickets').query({
      search: 'Assignment lifecycle',
      assignee: agent.id
    });
    assert.equal(assignedFilter.body.data.pagination.total, 1);

    const agentList = await as(agent, 'get', '/api/tickets');
    assert.ok(agentList.body.data.tickets.some((item) => item.ticketId === ticket.ticketId));
    assert.equal((await as(secondAgent, 'get', `/api/tickets/${ticket.ticketId}`)).status, 404);
    assert.equal((await as(agent, 'get', `/api/tickets/${ticket.ticketId}/assignee`)).status, 404);

    const inProgress = await as(agent, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'in_progress', expectedVersion: 1 });
    assert.equal(inProgress.status, 200);
    assert.equal(inProgress.body.data.ticket.version, 2);
    const pending = await as(agent, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'pending', expectedVersion: 2 });
    assert.equal(pending.status, 200);
    const resolved = await as(agent, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'resolved', expectedVersion: 3 });
    assert.equal(resolved.status, 200);
    assert.equal((await as(agent, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'in_progress', expectedVersion: 4 })).status, 409);
    const reopened = await as(manager, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'in_progress', expectedVersion: 4 });
    assert.equal(reopened.status, 200);
    assert.equal(reopened.body.data.ticket.activities.at(-1).eventType, 'reopened');
    const reResolved = await as(manager, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'resolved', expectedVersion: 5 });
    assert.equal(reResolved.status, 200);
    const closed = await as(administrator, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'closed', expectedVersion: 6 });
    assert.equal(closed.status, 200);
    assert.equal(closed.body.data.ticket.activities.at(-1).eventType, 'closed');
    assert.equal((await as(manager, 'patch', `/api/tickets/${ticket.ticketId}/status`)
      .send({ status: 'in_progress', expectedVersion: 7 })).status, 409);
    assert.equal((await assign(manager, closed.body.data.ticket, secondAgent)).status, 409);
    assert.ok(closed.body.data.ticket.activities.every((event, index, events) => (
      index === 0 || new Date(events[index - 1].occurredAt) <= new Date(event.occurredAt)
    )));

    const staleContent = await as(employee, 'patch', `/api/tickets/${ticket.ticketId}`)
      .send({ title: 'Stale content update', expectedVersion: 6 });
    assert.equal(staleContent.status, 409);
    const contentUpdate = await as(employee, 'patch', `/api/tickets/${ticket.ticketId}`)
      .send({ title: 'Updated by creator', expectedVersion: 7 });
    assert.equal(contentUpdate.status, 200);
    assert.equal(contentUpdate.body.data.ticket.activities.at(-1).eventType, 'content_updated');
    assert.deepEqual(contentUpdate.body.data.ticket.activities.at(-1).changes[0], {
      field: 'title',
      previous: 'Assignment lifecycle ticket',
      next: 'Updated by creator'
    });
    assert.equal((await as(otherEmployee, 'patch', `/api/tickets/${ticket.ticketId}`)
      .send({ title: 'Not mine', expectedVersion: 8 })).status, 404);

    const creatorAgentTicket = await createTicket(agent, 'Agent-created assigned elsewhere');
    const assignedElsewhere = await assign(manager, creatorAgentTicket, secondAgent);
    assert.equal(assignedElsewhere.status, 200);
    assert.equal((await as(agent, 'get', `/api/tickets/${creatorAgentTicket.ticketId}`)).status, 200);
    const creatorEdit = await as(agent, 'patch', `/api/tickets/${creatorAgentTicket.ticketId}`)
      .send({ title: 'Creator may still edit', expectedVersion: 1 });
    assert.equal(creatorEdit.status, 200);
    assert.equal((await as(agent, 'patch', `/api/tickets/${creatorAgentTicket.ticketId}/status`)
      .send({ status: 'in_progress', expectedVersion: 2 })).status, 403);

    const reassignTicket = await createTicket(employee, 'Reassignment test');
    const initialAssignment = await assign(administrator, reassignTicket, agent);
    assert.equal(initialAssignment.status, 200);
    const started = await as(agent, 'patch', `/api/tickets/${reassignTicket.ticketId}/status`)
      .send({ status: 'in_progress', expectedVersion: 1 });
    assert.equal(started.status, 200);
    const reassigned = await assign(manager, started.body.data.ticket, secondAgent);
    assert.equal(reassigned.status, 200);
    assert.equal(reassigned.body.data.ticket.status, 'assigned');
    assert.deepEqual(
      reassigned.body.data.ticket.activities.slice(-2).map((event) => event.eventType),
      ['reassigned', 'status_changed']
    );
    assert.equal((await as(agent, 'get', `/api/tickets/${reassignTicket.ticketId}`)).status, 404);
    assert.equal((await as(secondAgent, 'get', `/api/tickets/${reassignTicket.ticketId}`)).status, 200);

    const inactiveCurrentTicket = await createTicket(employee, 'Inactive assignee safety');
    const initiallyAssigned = await assign(manager, inactiveCurrentTicket, retiringAgent);
    assert.equal(initiallyAssigned.status, 200);
    await User.updateOne({ _id: retiringAgent._id }, { $set: { isActive: false } });
    assert.equal((await as(retiringAgent, 'get', `/api/tickets/${inactiveCurrentTicket.ticketId}`)).status, 401);
    const inactiveFilterOption = await as(manager, 'get', '/api/tickets/filter-options');
    assert.ok(inactiveFilterOption.body.data.assignees.some((option) => (
      option.id === retiringAgent.id && option.isActive === false
    )));
    const safelyReassigned = await assign(manager, initiallyAssigned.body.data.ticket, secondAgent);
    assert.equal(safelyReassigned.status, 200);
    assert.equal(safelyReassigned.body.data.ticket.assignee.id, secondAgent.id);

    const concurrentTicket = await createTicket(employee, 'Concurrent assignment and status');
    const concurrentAssigned = await assign(manager, concurrentTicket, agent);
    const concurrentVersion = concurrentAssigned.body.data.ticket.version;
    const raceResults = await Promise.all([
      as(manager, 'patch', `/api/tickets/${concurrentTicket.ticketId}/assignee`)
        .send({ assigneeId: secondAgent.id, expectedVersion: concurrentVersion }),
      as(manager, 'patch', `/api/tickets/${concurrentTicket.ticketId}/status`)
        .send({ status: 'in_progress', expectedVersion: concurrentVersion })
    ]);
    assert.equal(raceResults.filter((result) => result.status === 200).length, 1);
    assert.equal(raceResults.filter((result) => result.status === 409).length, 1);
    const raceFinal = await as(manager, 'get', `/api/tickets/${concurrentTicket.ticketId}`);
    assert.equal(raceFinal.body.data.ticket.version, concurrentVersion + 1);
    assert.equal(raceFinal.body.data.ticket.activities.length, concurrentAssigned.body.data.ticket.activities.length + 1);

    const legacyDocs = ['in_progress', 'pending'].map((status, index) => ({
      ticketId: `RN-${String(index).padStart(16, '0')}`,
      title: `Legacy ${status} ticket`,
      description: 'Created before activity history and versioning.',
      category: 'software',
      priority: 'medium',
      status,
      createdBy: employee._id,
      assignee: null,
      createdAt: new Date(),
      updatedAt: new Date()
    }));
    const legacyInsert = await Ticket.collection.insertMany(legacyDocs);
    createdTicketIds.push(...Object.values(legacyInsert.insertedIds));
    for (const [index, legacyDoc] of legacyDocs.entries()) {
      const legacyDetail = await as(manager, 'get', `/api/tickets/${legacyDoc.ticketId}`);
      assert.equal(legacyDetail.status, 200);
      assert.equal(legacyDetail.body.data.ticket.version, 0);
      assert.deepEqual(legacyDetail.body.data.ticket.activities, []);
      const legacyAssigned = await as(manager, 'patch', `/api/tickets/${legacyDoc.ticketId}/assignee`)
        .send({ assigneeId: agent.id, expectedVersion: 0 });
      assert.equal(legacyAssigned.status, 200);
      assert.equal(legacyAssigned.body.data.ticket.status, 'assigned');
      assert.equal(legacyAssigned.body.data.ticket.version, 1);
      assert.deepEqual(
        legacyAssigned.body.data.ticket.activities.map((event) => event.eventType),
        ['assigned', 'status_changed']
      );
      assert.equal(legacyAssigned.body.data.ticket.activities[0].changes[0].previous, null);
      assert.equal(legacyAssigned.body.data.ticket.activities[1].changes[0].previous, legacyDoc.status);
      assert.ok(legacyInsert.insertedIds[index]);
    }

    const invalidStatus = await as(agent, 'patch', `/api/tickets/${creatorAgentTicket.ticketId}/status`)
      .send({ status: 'closed', expectedVersion: 1 });
    assert.equal(invalidStatus.status, 403);
    assert.equal((await as(employee, 'patch', `/api/tickets/${creatorAgentTicket.ticketId}/assignee`)
      .send({ assigneeId: agent.id, expectedVersion: 1 })).status, 403);
  } finally {
    try {
      if (createdTicketIds.length && mongoose.connection.readyState === 1) {
        await Notification.deleteMany({ ticket: { $in: createdTicketIds } });
        await Ticket.deleteMany({ _id: { $in: createdTicketIds } });
      }
      if (createdUserIds.length && mongoose.connection.readyState === 1) {
        await User.deleteMany({ _id: { $in: createdUserIds } });
      }
    } finally {
      // Drop only the isolated database created for this test run.
      if (
        mongoose.connection.readyState === 1 &&
        mongoose.connection.name.toLowerCase() === isolatedTicketDatabase.toLowerCase() &&
        mongoose.connection.name.toLowerCase() !== developmentDatabaseName.toLowerCase()
      ) {
        await mongoose.connection.dropDatabase();
      }
        await mongoose.disconnect();
      }
    }
});
