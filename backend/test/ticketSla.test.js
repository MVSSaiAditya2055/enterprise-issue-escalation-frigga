const assert = require('node:assert/strict');
const test = require('node:test');
const {
  activitiesForBreach,
  createSlaTracking,
  dueResolutionBreach,
  dueResponseBreach,
  publicSla
} = require('../src/services/ticketSla');

const start = new Date('2026-01-01T00:00:00.000Z');
const policy = {
  priority: 'urgent',
  responseTimeMinutes: 30,
  resolutionTimeMinutes: 240,
  __v: 2
};

test('SLA snapshot calculates UTC calendar deadlines from policy minutes', () => {
  const sla = createSlaTracking(policy, start);
  assert.equal(sla.responseDeadlineAt.toISOString(), '2026-01-01T00:30:00.000Z');
  assert.equal(sla.resolutionCycles[0].deadlineAt.toISOString(), '2026-01-01T04:00:00.000Z');
  assert.equal(sla.policySnapshot.policyVersion, 2);
});

test('response breach retains the policy deadline separately from detection time', () => {
  const sla = createSlaTracking(policy, start);
  const beforeDeadline = new Date('2026-01-01T00:29:59.999Z');
  assert.equal(dueResponseBreach(sla, beforeDeadline), null);

  const detectedAt = new Date('2026-01-01T00:31:00.000Z');
  const breach = dueResponseBreach(sla, detectedAt);
  assert.equal(breach.deadlineAt.toISOString(), '2026-01-01T00:30:00.000Z');
  assert.equal(breach.detectedAt.toISOString(), detectedAt.toISOString());
  sla.firstResponseAt = detectedAt;
  assert.equal(dueResponseBreach(sla, new Date('2026-01-01T01:00:00.000Z')), null);
});

test('resolution breach is tied to its individual active resolution cycle', () => {
  const sla = createSlaTracking(policy, start);
  const cycle = sla.resolutionCycles[0];
  const detectedAt = new Date('2026-01-01T04:05:00.000Z');
  const breach = dueResolutionBreach(sla, detectedAt);
  assert.equal(breach.cycleNumber, 1);
  assert.equal(breach.deadlineAt.toISOString(), '2026-01-01T04:00:00.000Z');
  assert.equal(breach.detectedAt.toISOString(), detectedAt.toISOString());
  cycle.breach = { deadlineAt: breach.deadlineAt, detectedAt: breach.detectedAt };
  assert.equal(dueResolutionBreach(sla, new Date('2026-01-01T05:00:00.000Z')), null);
});

test('system breach activities require no actor and preserve both deadline and detection', () => {
  const breach = {
    reason: 'resolution',
    cycleNumber: 2,
    deadlineAt: new Date('2026-01-01T04:00:00.000Z'),
    detectedAt: new Date('2026-01-01T04:05:00.000Z')
  };
  const events = activitiesForBreach(breach);
  assert.deepEqual(events.map((event) => event.eventType), ['resolution_sla_breached', 'ticket_escalated']);
  assert.ok(events.every((event) => event.actorType === 'system' && event.actor === null));
  assert.equal(events[0].changes[0].next.deadlineAt.toISOString(), '2026-01-01T04:00:00.000Z');
  assert.equal(events[0].changes[0].next.detectedAt.toISOString(), '2026-01-01T04:05:00.000Z');
  assert.equal(publicSla(null), null);
});
