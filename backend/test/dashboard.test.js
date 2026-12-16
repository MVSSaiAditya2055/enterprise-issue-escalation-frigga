const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const test = require('node:test');
const request = require('supertest');
const createApp = require('../src/app');
const Ticket = require('../src/models/Ticket');
const User = require('../src/models/User');
const dashboardService = require('../src/services/dashboardService');
const {
  developmentDatabaseName,
  enabled,
  testDatabaseName,
  testUri,
  validateDatabaseIsolation
} = require('../src/utils/testDatabaseIsolation');

test('role dashboards aggregate authorized records and keep SLA obligations distinct', {
  skip: !enabled && 'Set an isolated MONGODB_TEST_URI to run MongoDB-backed dashboard tests.'
}, async () => {
  const createdUserIds = [];
  const createdTicketIds = [];
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const secret = process.env.JWT_SECRET;
  assert.ok(secret && secret.length >= 32, 'JWT_SECRET must be configured for database-backed dashboard tests.');

  async function createUser(role, name, isActive = true) {
    const user = await User.create({
      name,
      email: `${name.toLowerCase()}-${unique}@example.test`,
      passwordHash: await bcrypt.hash('dashboard-test-password', 4),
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

  const runDatabaseName = `${testDatabaseName}-dashboard-${process.pid}-${Date.now()}`;
  const runTestUrl = new URL(testUri);
  runTestUrl.pathname = `/${runDatabaseName}`;
  runTestUrl.searchParams.delete('dbName');
  const runTestUri = runTestUrl.toString();

  function makeSla(now, {
    responseDurationMinutes = 100,
    responseState = 'pending',
    responseDeadlineOffsetMs,
    resolutionDurationMinutes = 200,
    resolutionCycles,
    escalations = []
  } = {}) {
    const deadlineOffset = responseDeadlineOffsetMs ?? (responseState === 'approaching'
      ? responseDurationMinutes * 60_000 * 0.25
      : ['overdue', 'on-time', 'late'].includes(responseState) ? -60_000
        : responseDurationMinutes * 60_000);
    const responseDeadlineAt = new Date(now.getTime() + deadlineOffset);
    const capturedAt = new Date(responseDeadlineAt.getTime() - responseDurationMinutes * 60_000);
    const firstResponseAt = responseState === 'on-time'
      ? new Date(responseDeadlineAt.getTime() - 1)
      : responseState === 'late'
        ? new Date(responseDeadlineAt.getTime() + 1)
        : null;
    return {
      policySnapshot: {
        priority: 'high',
        responseTimeMinutes: responseDurationMinutes,
        resolutionTimeMinutes: resolutionDurationMinutes,
        policyVersion: 1,
        capturedAt
      },
      responseDeadlineAt,
      firstResponseAt,
      responseBreach: responseState === 'late'
        ? { deadlineAt: responseDeadlineAt, detectedAt: firstResponseAt }
        : null,
      resolutionCycles: resolutionCycles || [{
        cycleNumber: 1,
        startedAt: capturedAt,
        deadlineAt: new Date(capturedAt.getTime() + resolutionDurationMinutes * 60_000),
        resolvedAt: null,
        breach: null
      }],
      escalations
    };
  }

  try {
    validateDatabaseIsolation(runTestUri, process.env.MONGODB_URI);
    await mongoose.connect(runTestUri);
    assert.equal(mongoose.connection.name.toLowerCase(), runDatabaseName.toLowerCase());
    assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
    await User.ensureBootstrapAdminIndex();
    await User.init();
    await Ticket.ensureTicketIndexes();

    const now = new Date('2026-01-01T00:00:00.000Z');
    const employee = await createUser('employee', 'DashboardEmployee');
    const otherEmployee = await createUser('employee', 'DashboardOtherEmployee');
    const agent = await createUser('support_agent', 'DashboardAgent');
    const secondAgent = await createUser('support_agent', 'DashboardSecondAgent');
    const inactiveAgent = await createUser('support_agent', 'DashboardInactiveAgent', false);
    const manager = await createUser('support_manager', 'DashboardManager');
    const administrator = await createUser('administrator', 'DashboardAdmin');

    const ids = Array.from({ length: 6 }, () => new mongoose.Types.ObjectId());
    const ticketIds = ids.map((_, index) => `RN-${String(index + 1).padStart(16, '0')}`);
    const firstSla = makeSla(now, {
      responseState: 'on-time',
      resolutionCycles: [{
        cycleNumber: 1,
        startedAt: new Date(now.getTime() - 60_000),
        deadlineAt: new Date(now.getTime() + 50 * 60_000),
        resolvedAt: null,
        breach: null
      }]
    });
    const secondSla = makeSla(now, {
      responseState: 'late',
      resolutionCycles: [
        {
          cycleNumber: 1,
          startedAt: new Date(now.getTime() - 240 * 60_000),
          deadlineAt: new Date(now.getTime() - 60_000),
          resolvedAt: new Date(now.getTime() - 30_000),
          breach: {
            deadlineAt: new Date(now.getTime() - 60_000),
            detectedAt: new Date(now.getTime() - 30_000)
          }
        },
        {
          cycleNumber: 2,
          startedAt: now,
          deadlineAt: new Date(now.getTime() + 200 * 60_000),
          resolvedAt: null,
          breach: null
        }
      ],
      escalations: [
        { reason: 'response', deadlineAt: now, detectedAt: now, escalatedAt: now },
        { reason: 'resolution', cycleNumber: 1, deadlineAt: now, detectedAt: now, escalatedAt: now }
      ]
    });
    const approachingSla = makeSla(now, {
      responseState: 'approaching',
      responseDurationMinutes: 100,
      resolutionDurationMinutes: 480,
      resolutionCycles: [{
        cycleNumber: 1,
        startedAt: new Date(now.getTime() - 24 * 60 * 60_000),
        deadlineAt: new Date(now.getTime() + 12 * 60 * 60_000),
        resolvedAt: null,
        breach: null
      }]
    });
    const overdueSla = makeSla(now, {
      responseState: 'overdue',
      resolutionCycles: [{
        cycleNumber: 1,
        startedAt: new Date(now.getTime() - 300 * 60_000),
        deadlineAt: new Date(now.getTime() - 60_000),
        resolvedAt: null,
        breach: null
      }],
      escalations: [
        { reason: 'response', deadlineAt: now, detectedAt: now, escalatedAt: now }
      ]
    });
    const cappedWindowSla = makeSla(now, {
      responseDurationMinutes: 525600,
      resolutionDurationMinutes: 525600,
      responseDeadlineOffsetMs: 25 * 60 * 60_000,
      resolutionCycles: [{
        cycleNumber: 1,
        startedAt: new Date(now.getTime() - 365 * 24 * 60 * 60_000),
        deadlineAt: new Date(now.getTime() + 25 * 60 * 60_000),
        resolvedAt: null,
        breach: null
      }]
    });
    const createdAt = new Date(now.getTime() - 24 * 60 * 60_000);
    const docs = [
      {
        _id: ids[0],
        ticketId: ticketIds[0],
        title: 'Employee pending ticket',
        description: 'Employee-owned pending ticket.',
        category: 'account_access',
        priority: 'high',
        status: 'pending',
        createdBy: employee._id,
        assignee: agent._id,
        createdAt,
        updatedAt: new Date(now.getTime() - 10_000),
        sla: firstSla,
        activities: [{
          eventType: 'ticket_created',
          actorType: 'user',
          actor: employee._id,
          occurredAt: createdAt,
          changes: []
        }]
      },
      {
        _id: ids[1],
        ticketId: ticketIds[1],
        title: 'Agent created elsewhere',
        description: 'Created by one agent and assigned to another.',
        category: 'software',
        priority: 'urgent',
        status: 'in_progress',
        createdBy: agent._id,
        assignee: secondAgent._id,
        createdAt,
        updatedAt: new Date(now.getTime() - 5_000),
        sla: secondSla,
        activities: [{
          eventType: 'status_changed',
          actorType: 'user',
          actor: secondAgent._id,
          occurredAt: new Date(now.getTime() - 5_000),
          changes: [{ field: 'status', previous: 'assigned', next: 'in_progress' }]
        }]
      },
      {
        _id: ids[2],
        ticketId: ticketIds[2],
        title: 'Unassigned urgent approaching',
        description: 'Unassigned ticket approaching its response deadline.',
        category: 'network',
        priority: 'urgent',
        status: 'open',
        createdBy: otherEmployee._id,
        assignee: null,
        createdAt,
        updatedAt: new Date(now.getTime() - 20_000),
        sla: approachingSla,
        activities: []
      },
      {
        _id: ids[3],
        ticketId: ticketIds[3],
        title: 'Inactive assignee overdue',
        description: 'Ticket remains assigned to an inactive agent.',
        category: 'hardware',
        priority: 'medium',
        status: 'assigned',
        createdBy: otherEmployee._id,
        assignee: inactiveAgent._id,
        createdAt,
        updatedAt: new Date(now.getTime() - 2_000),
        sla: overdueSla,
        activities: []
      },
      {
        _id: ids[4],
        ticketId: ticketIds[4],
        title: 'Legacy ticket without SLA',
        description: 'Legacy record has no SLA snapshot.',
        category: 'other',
        priority: 'low',
        status: 'open',
        createdBy: employee._id,
        assignee: agent._id,
        createdAt,
        updatedAt: new Date(now.getTime() - 1_000),
        activities: []
      },
      {
        _id: ids[5],
        ticketId: ticketIds[5],
        title: 'SLA approaching cap boundary',
        description: 'A yearly SLA is more than 24 hours from its deadline.',
        category: 'software',
        priority: 'low',
        status: 'open',
        createdBy: otherEmployee._id,
        assignee: secondAgent._id,
        createdAt,
        updatedAt: new Date(now.getTime() - 500),
        sla: cappedWindowSla,
        activities: []
      }
    ];
    await Ticket.collection.insertMany(docs);
    createdTicketIds.push(...ids);

    assert.equal((await request(createApp()).get('/api/dashboard')).status, 401);
    const employeeResponse = await as(employee, 'get', '/api/dashboard');
    assert.equal(employeeResponse.status, 200);
    assert.equal(employeeResponse.body.data.role, 'employee');
    assert.equal(employeeResponse.body.data.tickets.total, 2);
    assert.equal(employeeResponse.body.data.tickets.active, 2);
    assert.equal(employeeResponse.body.data.tickets.pending, 1);
    assert.deepEqual(employeeResponse.body.data.byStatus, {
      open: 1,
      assigned: 0,
      in_progress: 0,
      pending: 1,
      resolved: 0,
      closed: 0
    });
    assert.equal(JSON.stringify(employeeResponse.body).includes('DashboardOtherEmployee'), false);

    const employeeDashboard = await dashboardService.getDashboard(employee, now);
    assert.deepEqual(employeeDashboard.recentTickets.map((ticket) => ticket.ticketId).sort(), [
      ticketIds[0],
      ticketIds[4]
    ].sort());

    const agentDashboard = await dashboardService.getDashboard(agent, now);
    assert.equal(agentDashboard.assigned.total, 2);
    assert.equal(agentDashboard.assigned.active, 2);
    assert.equal(agentDashboard.assigned.pending, 1);
    assert.equal(agentDashboard.personallyCreated.total, 1);
    assert.equal(agentDashboard.assigned.sla.response.completedOnTime, 1);
    assert.equal(agentDashboard.assigned.sla.response.outstandingPending, 0);
    assert.equal(agentDashboard.assigned.sla.response.complianceRate, 1);
    assert.equal(Object.hasOwn(agentDashboard, 'usersByRole'), false);

    const managerDashboard = await dashboardService.getDashboard(manager, now);
    assert.equal(managerDashboard.tickets.total, 6);
    assert.equal(managerDashboard.tickets.active, 6);
    assert.equal(managerDashboard.tickets.pending, 1);
    assert.equal(managerDashboard.tickets.unassignedActive, 1);
    assert.equal(managerDashboard.sla.tickets.tracked, 5);
    assert.equal(managerDashboard.sla.tickets.withoutSla, 1);
    assert.equal(managerDashboard.sla.tickets.responseBreach, 2);
    assert.equal(managerDashboard.sla.tickets.resolutionBreach, 2);
    assert.equal(managerDashboard.sla.tickets.anyBreach, 2);
    assert.equal(managerDashboard.sla.tickets.escalated, 2);
    assert.equal(managerDashboard.sla.tickets.escalationEvents, 3);
    assert.deepEqual(managerDashboard.sla.response, {
      completedOnTime: 1,
      completedLate: 1,
      completed: 2,
      outstandingPending: 2,
      outstandingOverdue: 1,
      approaching: 1,
      complianceRate: 0.5
    });
    assert.deepEqual(managerDashboard.sla.resolution, {
      completedOnTime: 0,
      completedLate: 1,
      completed: 1,
      outstandingPending: 4,
      outstandingOverdue: 1,
      approaching: 1,
      complianceRate: 0
    });
    assert.ok(managerDashboard.workloadByAgent.some((row) => (
      row.agentId === inactiveAgent.id && row.isActive === false && row.active === 1
    )));
    assert.ok(managerDashboard.attentionTickets.some((ticket) => ticket.ticketId === ticketIds[2]));
    assert.ok(managerDashboard.attentionTickets.some((ticket) => ticket.ticketId === ticketIds[3]));
    assert.equal(managerDashboard.attentionTickets.some((ticket) => ticket.ticketId === ticketIds[4]), false);
    assert.equal(Object.hasOwn(managerDashboard, 'usersByRole'), false);
    assert.equal(
      managerDashboard.recentActivity.some((activity) => Object.hasOwn(activity, 'changes')),
      false
    );

    const adminDashboard = await dashboardService.getDashboard(administrator, now);
    assert.equal(adminDashboard.usersByRole.employee.active, 2);
    assert.equal(adminDashboard.usersByRole.support_agent.inactive, 1);
    assert.equal(JSON.stringify(adminDashboard.usersByRole).includes('@example.test'), false);
  } finally {
    try {
      if (createdTicketIds.length && mongoose.connection.readyState === 1) {
        await Ticket.deleteMany({ _id: { $in: createdTicketIds } });
      }
      if (createdUserIds.length && mongoose.connection.readyState === 1) {
        await User.deleteMany({ _id: { $in: createdUserIds } });
      }
    } finally {
      // Drop only the isolated database created for this test run.
      if (
        mongoose.connection.readyState === 1 &&
        mongoose.connection.name.toLowerCase() === runDatabaseName.toLowerCase() &&
        mongoose.connection.name.toLowerCase() !== developmentDatabaseName.toLowerCase()
      ) {
        await mongoose.connection.dropDatabase();
      }
      await mongoose.disconnect();
    }
  }
});