const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const test = require('node:test');
const request = require('supertest');
const createApp = require('../src/app');
const Ticket = require('../src/models/Ticket');
const User = require('../src/models/User');
const {
  developmentDatabaseName,
  enabled,
  testDatabaseName,
  testUri,
  validateDatabaseIsolation
} = require('../src/utils/testDatabaseIsolation');

test('ticket API enforces ownership, role rules, and collision-safe ticket IDs', {
  skip: !enabled && 'Set an isolated MONGODB_TEST_URI to run MongoDB-backed ticket API tests.'
}, async () => {
  const createdUserIds = [];
  const createdTicketIds = [];
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && secret.length >= 32, 'JWT_SECRET must be configured for database-backed ticket tests.');

  async function createUser(role, name) {
    const user = await User.create({
      name,
      email: `${name.toLowerCase()}-${unique}@example.test`,
      passwordHash: await bcrypt.hash('ticket-test-password', 4),
      role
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

  try {
    validateDatabaseIsolation(testUri, process.env.MONGODB_URI);
    await mongoose.connect(testUri);
    assert.equal(mongoose.connection.name.toLowerCase(), testDatabaseName.toLowerCase());
    assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
    await User.ensureBootstrapAdminIndex();
    await User.init();
    await Ticket.ensureTicketIndexes();

    const employee = await createUser('employee', 'TicketEmployee');
    const otherEmployee = await createUser('employee', 'OtherTicketEmployee');
    const agent = await createUser('support_agent', 'TicketAgent');
    const manager = await createUser('support_manager', 'TicketManager');
    const administrator = await createUser('administrator', 'TicketAdmin');
    const app = createApp();
    const ticketContent = {
      title: 'Cannot access account',
      description: 'The account login is failing.',
      category: 'account_access',
      priority: 'high'
    };

    assert.equal((await request(app).get('/api/tickets')).status, 401);

    const protectedCreate = await as(employee, 'post', '/api/tickets')
      .send({ ...ticketContent, createdBy: otherEmployee.id, status: 'closed', assignee: agent.id });
    assert.equal(protectedCreate.status, 400);

    const created = await as(employee, 'post', '/api/tickets').send(ticketContent);
    assert.equal(created.status, 201);
    const createdTicket = created.body.data.ticket;
    createdTicketIds.push(new mongoose.Types.ObjectId(createdTicket.id));
    assert.match(createdTicket.ticketId, /^RN-[0-9A-HJKMNP-TV-Z]{16}$/);
    assert.equal(createdTicket.status, 'open');
    assert.equal(createdTicket.createdBy.id, employee.id);
    assert.equal(createdTicket.assignee, null);
    assert.equal(JSON.stringify(created.body).includes('passwordHash'), false);

    await assert.rejects(Ticket.create({
      ...ticketContent,
      ticketId: createdTicket.ticketId,
      createdBy: employee._id,
      status: 'open',
      assignee: null
    }), { code: 11000 });

    const otherList = await as(otherEmployee, 'get', '/api/tickets');
    assert.equal(otherList.status, 200);
    assert.equal(otherList.body.data.pagination.total, 0);
    assert.equal((await as(otherEmployee, 'get', `/api/tickets/${createdTicket.ticketId}`)).status, 404);
    assert.equal((await as(otherEmployee, 'patch', `/api/tickets/${createdTicket.ticketId}`).send({ title: 'Not mine' })).status, 404);
    assert.equal((await as(employee, 'patch', `/api/tickets/${createdTicket.ticketId}/status`).send({ status: 'in_progress' })).status, 403);
    assert.equal((await as(employee, 'patch', `/api/tickets/${createdTicket.ticketId}`).send({ status: 'closed' })).status, 400);

    const ownList = await as(employee, 'get', '/api/tickets?page=1&limit=1');
    assert.equal(ownList.status, 200);
    assert.equal(ownList.body.data.pagination.total, 1);
    const ownDetail = await as(employee, 'get', `/api/tickets/${createdTicket.ticketId}`);
    assert.equal(ownDetail.status, 200);
    assert.equal((await as(employee, 'patch', `/api/tickets/${createdTicket.ticketId}`).send({ title: 'Updated ticket title' })).status, 200);

    const agentDetail = await as(agent, 'get', `/api/tickets/${createdTicket.ticketId}`);
    assert.equal(agentDetail.status, 200);
    const agentList = await as(agent, 'get', '/api/tickets');
    assert.equal(agentList.status, 200);
    assert.ok(agentList.body.data.tickets.some((ticket) => ticket.ticketId === createdTicket.ticketId));
    assert.equal((await as(agent, 'patch', `/api/tickets/${createdTicket.ticketId}`).send({ createdBy: otherEmployee.id })).status, 400);
    assert.equal((await as(agent, 'patch', `/api/tickets/${createdTicket.ticketId}/status`).send({ status: 'resolved' })).status, 409);
    assert.equal((await as(agent, 'patch', `/api/tickets/${createdTicket.ticketId}/status`).send({ status: 'in_progress' })).status, 200);
    assert.equal((await as(agent, 'patch', `/api/tickets/${createdTicket.ticketId}/status`).send({ status: 'resolved' })).status, 200);
    assert.equal((await as(agent, 'patch', `/api/tickets/${createdTicket.ticketId}/status`).send({ status: 'closed' })).status, 409);
    assert.equal((await as(manager, 'patch', `/api/tickets/${createdTicket.ticketId}/status`).send({ status: 'in_progress' })).status, 200);
    assert.equal((await as(administrator, 'patch', `/api/tickets/${createdTicket.ticketId}/status`).send({ status: 'resolved' })).status, 200);
    assert.equal((await as(manager, 'patch', `/api/tickets/${createdTicket.ticketId}/status`).send({ status: 'closed' })).status, 200);

    const raceCreated = await as(employee, 'post', '/api/tickets')
      .send({ ...ticketContent, title: 'Concurrent status transition' });
    assert.equal(raceCreated.status, 201);
    const raceTicket = raceCreated.body.data.ticket;
    createdTicketIds.push(new mongoose.Types.ObjectId(raceTicket.id));
    const simultaneousTransitions = await Promise.all([
      as(agent, 'patch', `/api/tickets/${raceTicket.ticketId}/status`).send({ status: 'in_progress' }),
      as(manager, 'patch', `/api/tickets/${raceTicket.ticketId}/status`).send({ status: 'in_progress' })
    ]);
    assert.equal(simultaneousTransitions.filter((response) => response.status === 200).length, 1);
    assert.equal(simultaneousTransitions.filter((response) => response.status === 409).length, 1);

    const invalidInput = await as(employee, 'post', '/api/tickets').send({ ...ticketContent, priority: 'immediate' });
    assert.equal(invalidInput.status, 400);
    assert.equal((await as(employee, 'get', '/api/tickets?page=9007199254740992')).status, 400);

    const concurrentCreates = await Promise.all(Array.from({ length: 20 }, (_, index) => (
      as(agent, 'post', '/api/tickets').send({
        ...ticketContent,
        title: `Concurrent ticket ${index}`
      })
    )));
    for (const response of concurrentCreates) {
      assert.equal(response.status, 201, response.body.error?.message);
      createdTicketIds.push(new mongoose.Types.ObjectId(response.body.data.ticket.id));
    }
    const concurrentIds = concurrentCreates.map((response) => response.body.data.ticket.ticketId);
    assert.equal(new Set(concurrentIds).size, concurrentIds.length);
  } finally {
    try {
      if (createdTicketIds.length && mongoose.connection.readyState === 1) {
        await Ticket.deleteMany({ _id: { $in: createdTicketIds } });
      }
      if (createdUserIds.length && mongoose.connection.readyState === 1) {
        await User.deleteMany({ _id: { $in: createdUserIds } });
      }
    } finally {
      await mongoose.disconnect();
    }
  }
});
