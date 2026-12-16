const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const {
  createNotificationIntent,
  createSlaNotificationIntent
} = require('../src/services/notificationService');

test('notification intent recipients are deduplicated and SLA cycle keys remain distinct', () => {
  const creator = new mongoose.Types.ObjectId();
  const assignee = new mongoose.Types.ObjectId();
  const ticket = {
    _id: new mongoose.Types.ObjectId(),
    ticketId: 'RN-0123456789ABCDEFG'
  };
  const generic = createNotificationIntent({
    type: 'ticket_status_changed',
    message: 'A ticket status changed.',
    recipientIds: [creator, creator.toString(), assignee]
  });
  assert.deepEqual(generic.recipientIds.sort(), [creator.toString(), assignee.toString()].sort());

  const response = createSlaNotificationIntent(ticket, {
    reason: 'response',
    cycleNumber: null,
    detectedAt: new Date('2026-01-01T00:31:00.000Z')
  });
  const firstResolution = createSlaNotificationIntent(ticket, {
    reason: 'resolution',
    cycleNumber: 1,
    detectedAt: new Date('2026-01-01T04:01:00.000Z')
  });
  const reopenedResolution = createSlaNotificationIntent(ticket, {
    reason: 'resolution',
    cycleNumber: 2,
    detectedAt: new Date('2026-01-01T09:01:00.000Z')
  });
  assert.equal(response.type, 'sla_escalated');
  assert.equal(firstResolution.type, 'sla_escalated');
  assert.equal(reopenedResolution.type, 'sla_escalated');
  assert.equal(new Set([
    response.eventKey,
    firstResolution.eventKey,
    reopenedResolution.eventKey
  ]).size, 3);
  assert.match(response.message, /Response SLA/);
  assert.match(firstResolution.message, /Resolution SLA/);
});
