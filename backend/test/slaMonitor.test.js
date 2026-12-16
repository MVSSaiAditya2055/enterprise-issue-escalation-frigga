const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const test = require('node:test');
const AuditLog = require('../src/models/AuditLog');
const Notification = require('../src/models/Notification');
const Ticket = require('../src/models/Ticket');
const User = require('../src/models/User');
const { createSlaMonitor, scanDueTickets } = require('../src/services/slaMonitorService');
const { initializeDefaultPolicies } = require('../src/services/slaPolicyService');
const ticketService = require('../src/services/ticketService');
const { scanPendingAuditIntents } = require('../src/services/auditService');
const {
  developmentDatabaseName,
  enabled,
  testDatabaseName,
  testUri,
  validateDatabaseIsolation
} = require('../src/utils/testDatabaseIsolation');

test('monitor prevents overlapping runs and waits for active work during shutdown', async () => {
  let releaseScan;
  let scans = 0;
  let cleared = false;
  const scanPromise = new Promise((resolve) => { releaseScan = resolve; });
  const monitor = createSlaMonitor({
    intervalMs: 1000,
    scan: async () => {
      scans += 1;
      await scanPromise;
    },
    setIntervalFn: () => ({ unref() {} }),
    clearIntervalFn: () => { cleared = true; }
  });
  monitor.start();
  await Promise.resolve();
  const first = monitor.runOnce();
  const concurrent = monitor.runOnce();
  assert.equal(scans, 1);
  assert.equal(first, concurrent);
  let stopped = false;
  const stopping = monitor.stop().then(() => { stopped = true; });
  await Promise.resolve();
  assert.equal(stopped, false);
  releaseScan();
  await stopping;
  assert.equal(cleared, true);
  assert.deepEqual(await monitor.runOnce(), { stopped: true });
});

test('monitor logs run failures and remains available for a later execution', async () => {
  const errors = [];
  let attempts = 0;
  const monitor = createSlaMonitor({
    intervalMs: 1000,
    scan: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('test scan failure');
      return { responseBreaches: 0, resolutionBreaches: 0 };
    },
    logger: { error: (...args) => errors.push(args) }
  });
  assert.ok((await monitor.runOnce()).error);
  assert.equal(errors.length, 1);
  assert.deepEqual(await monitor.runOnce(), { responseBreaches: 0, resolutionBreaches: 0 });
  await monitor.stop();
});

test('SLA recording handles late responses and resolutions before the monitor runs', {
  skip: !enabled && 'Set an isolated MONGODB_TEST_URI to run MongoDB-backed SLA tests.'
}, async () => {
  const createdUserIds = [];
  const createdTicketIds = [];
  const unique = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const start = new Date('2026-01-01T00:00:00.000Z');

  async function createUser(role, name) {
    const user = await User.create({
      name,
      email: `${name.toLowerCase()}-${unique}@example.test`,
      passwordHash: await bcrypt.hash('sla-test-password', 4),
      role,
      isActive: true
    });
    createdUserIds.push(user._id);
    return user;
  }

  async function createTicket(employee, title) {
    const result = await ticketService.createTicket({
      title,
      description: 'SLA test ticket.',
      category: 'software',
      priority: 'urgent'
    }, employee, start);
    createdTicketIds.push(new mongoose.Types.ObjectId(result.id));
    return result;
  }

  try {
    validateDatabaseIsolation(testUri, process.env.MONGODB_URI);
    const isolatedSlaDatabase = `${testDatabaseName}_sla_monitor`;
    await mongoose.connect(testUri, { dbName: isolatedSlaDatabase });
    assert.equal(mongoose.connection.name.toLowerCase(), isolatedSlaDatabase.toLowerCase());
    assert.notEqual(mongoose.connection.name.toLowerCase(), developmentDatabaseName.toLowerCase());
    await Ticket.ensureTicketIndexes();
    await AuditLog.ensureAuditIndexes();
    await User.init();
    await initializeDefaultPolicies();

    const employee = await createUser('employee', 'SlaEmployee');
    const agent = await createUser('support_agent', 'SlaAgent');
    const manager = await createUser('support_manager', 'SlaManager');

    const lateResponse = await createTicket(employee, 'Late first response');
    const priorityChanged = await ticketService.updateTicket(
      lateResponse.ticketId,
      { priority: 'low' },
      employee,
      0
    );
    assert.equal(priorityChanged.sla.policySnapshot.priority, 'urgent');
    assert.equal(priorityChanged.sla.responseDeadlineAt.toISOString(), lateResponse.sla.responseDeadlineAt.toISOString());
    const responseAssigned = await ticketService.assignTicket(
      lateResponse.ticketId,
      agent.id,
      manager,
      priorityChanged.version
    );
    const responseTime = new Date(start.getTime() + 31 * 60_000);
    const responded = await ticketService.updateTicketStatus(
      lateResponse.ticketId,
      'in_progress',
      agent,
      responseAssigned.version,
      responseTime
    );
    assert.equal(responded.sla.firstResponseAt.toISOString(), responseTime.toISOString());
    assert.equal(responded.sla.responseBreach.deadlineAt.toISOString(), '2026-01-01T00:30:00.000Z');
    assert.equal(responded.sla.responseBreach.detectedAt.toISOString(), responseTime.toISOString());
    assert.deepEqual(responded.sla.escalations.map((entry) => entry.reason), ['response']);
    assert.deepEqual(
      responded.activities.slice(-2).map((activity) => activity.eventType),
      ['response_sla_breached', 'ticket_escalated']
    );
    assert.ok(responded.activities.slice(-2).every(
      (activity) => activity.actorType === 'system' && activity.actor === null
    ));
    assert.equal(
      await Notification.countDocuments({ ticket: lateResponse.id, type: 'sla_escalated' }),
      3,
      'one logical response breach event is delivered once to each currently eligible recipient'
    );

    const lateResolution = await createTicket(employee, 'Late resolution');
    const resolutionAssigned = await ticketService.assignTicket(
      lateResolution.ticketId,
      agent.id,
      manager,
      0
    );
    const onTimeResponse = new Date(start.getTime() + 10 * 60_000);
    const resolutionStarted = await ticketService.updateTicketStatus(
      lateResolution.ticketId,
      'in_progress',
      agent,
      resolutionAssigned.version,
      onTimeResponse
    );
    const resolutionTime = new Date(start.getTime() + 241 * 60_000);
    const resolved = await ticketService.updateTicketStatus(
      lateResolution.ticketId,
      'resolved',
      agent,
      resolutionStarted.version,
      resolutionTime
    );
    assert.equal(resolved.sla.resolutionCycles[0].deadlineAt.toISOString(), '2026-01-01T04:00:00.000Z');
    assert.equal(resolved.sla.resolutionCycles[0].breach.deadlineAt.toISOString(), '2026-01-01T04:00:00.000Z');
    assert.equal(resolved.sla.resolutionCycles[0].breach.detectedAt.toISOString(), resolutionTime.toISOString());
    assert.deepEqual(resolved.sla.escalations.map((entry) => entry.reason), ['resolution']);
    assert.equal(resolved.activities.filter((activity) => activity.eventType === 'resolution_sla_breached').length, 1);
    assert.equal(
      await Notification.countDocuments({ ticket: lateResolution.id, type: 'sla_escalated' }),
      3,
      'the first resolution cycle produces one escalation notification per eligible recipient'
    );

    const monitored = await createTicket(employee, 'Monitor-detected breach');
    const monitorResult = await scanDueTickets(new Date(start.getTime() + 5 * 60 * 60_000));
    assert.ok(monitorResult.responseBreaches >= 1);
    assert.ok(monitorResult.resolutionBreaches >= 1);
    const monitoredAfterFirstRun = await Ticket.findById(monitored.id);
    const firstBreachCount = monitoredAfterFirstRun.activities.filter(
      (activity) => activity.eventType === 'ticket_escalated'
    ).length;
    assert.equal(firstBreachCount, 2);
    assert.deepEqual(
      await scanDueTickets(new Date(start.getTime() + 6 * 60 * 60_000)),
      { responseBreaches: 0, resolutionBreaches: 0 }
    );
    const monitoredAfterRepeat = await Ticket.findById(monitored.id);
    assert.equal(
      monitoredAfterRepeat.activities.filter((activity) => activity.eventType === 'ticket_escalated').length,
      firstBreachCount
    );
    const auditDispatch = await scanPendingAuditIntents();
    assert.ok(auditDispatch.processed >= 4);
    const systemAuditEvents = await AuditLog.find({ resourceId: monitored.ticketId })
      .sort({ occurredAt: 1, _id: 1 });
    assert.deepEqual(
      systemAuditEvents
        .filter((event) => event.action.startsWith('sla.'))
        .map((event) => [event.action, event.actorType]),
      [
        ['sla.response_breached', 'system'],
        ['sla.escalated', 'system'],
        ['sla.resolution_breached', 'system'],
        ['sla.escalated', 'system']
      ]
    );
    assert.equal(
      await Notification.countDocuments({ ticket: monitored.id, type: 'sla_escalated' }),
      4,
      'repeated SLA scans do not duplicate response or resolution breach notifications'
    );

    const raceTicket = await createTicket(employee, 'Monitor and response race');
    const raceAssigned = await ticketService.assignTicket(raceTicket.ticketId, agent.id, manager, 0);
    const lateTime = new Date(start.getTime() + 31 * 60_000);
    const race = await Promise.allSettled([
      scanDueTickets(lateTime),
      ticketService.updateTicketStatus(
        raceTicket.ticketId,
        'in_progress',
        agent,
        raceAssigned.version,
        lateTime
      )
    ]);
    let responseMutation = race.find((result) => result.status === 'fulfilled'
      && result.value?.status === 'in_progress');
    if (!responseMutation) {
      const current = await ticketService.getTicket(raceTicket.ticketId, manager);
      responseMutation = {
        status: 'fulfilled',
        value: await ticketService.updateTicketStatus(
          raceTicket.ticketId,
          'in_progress',
          agent,
          current.version,
          lateTime
        )
      };
    }
    assert.equal(responseMutation.value.sla.responseBreach.deadlineAt.toISOString(), '2026-01-01T00:30:00.000Z');
    const racePersisted = await Ticket.findById(raceTicket.id);
    assert.equal(racePersisted.activities.filter((activity) => activity.eventType === 'response_sla_breached').length, 1);
    assert.equal(racePersisted.activities.filter((activity) => activity.eventType === 'ticket_escalated').length, 1);

    const reopened = await ticketService.updateTicketStatus(
      resolved.ticketId,
      'in_progress',
      manager,
      resolved.version,
      new Date(start.getTime() + 5 * 60 * 60_000)
    );
    assert.equal(reopened.sla.responseDeadlineAt.toISOString(), lateResolution.sla.responseDeadlineAt.toISOString());
    assert.equal(reopened.sla.firstResponseAt.toISOString(), onTimeResponse.toISOString());
    assert.equal(reopened.sla.resolutionCycles.length, 2);
    assert.equal(reopened.sla.resolutionCycles[0].breach.detectedAt.toISOString(), resolutionTime.toISOString());
    assert.equal(reopened.sla.resolutionCycles[1].deadlineAt.toISOString(), '2026-01-01T09:00:00.000Z');
    assert.equal(reopened.sla.escalations.length, 1);
    const reopenedLateResolution = await ticketService.updateTicketStatus(
      resolved.ticketId,
      'resolved',
      manager,
      reopened.version,
      new Date(start.getTime() + 9 * 60 * 60_000 + 60_000)
    );
    assert.equal(reopenedLateResolution.sla.resolutionCycles[1].breach.deadlineAt.toISOString(), '2026-01-01T09:00:00.000Z');
    assert.equal(reopenedLateResolution.sla.escalations.length, 2);
    const resolutionNotifications = await Notification.find({
      ticket: lateResolution.id,
      type: 'sla_escalated'
    }).select('recipient eventKey');
    assert.equal(resolutionNotifications.length, 6);
    assert.equal(new Set(resolutionNotifications.map((item) => item.eventKey)).size, 2);
  } finally {
    try {
      if (createdTicketIds.length && mongoose.connection.readyState === 1) {
        await Notification.deleteMany({ ticket: { $in: createdTicketIds } });
        const ticketsForCleanup = await Ticket.find({ _id: { $in: createdTicketIds } }).select('ticketId');
        if (ticketsForCleanup.length) {
          await AuditLog.deleteMany({ resourceId: { $in: ticketsForCleanup.map(({ ticketId }) => ticketId) } });
        }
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
