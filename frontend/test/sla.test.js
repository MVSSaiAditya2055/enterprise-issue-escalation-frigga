import assert from 'node:assert/strict';
import test from 'node:test';
import { getSlaIndicators } from '../src/utils/sla.js';

const now = new Date('2026-01-01T01:00:00.000Z');

test('legacy tickets without SLA snapshots report tracking as unavailable', () => {
  assert.deepEqual(getSlaIndicators(null, 'in_progress', now), {
    available: false,
    response: null,
    resolution: null,
    escalated: false
  });
});

test('SLA indicators distinguish on-track, overdue, met, breached, and escalated states', () => {
  const sla = {
    responseDeadlineAt: '2026-01-01T01:30:00.000Z',
    firstResponseAt: null,
    responseBreach: null,
    resolutionCycles: [{
      cycleNumber: 1,
      deadlineAt: '2026-01-01T02:00:00.000Z',
      resolvedAt: null,
      breach: null
    }],
    escalations: []
  };
  assert.deepEqual(getSlaIndicators(sla, 'in_progress', now), {
    available: true,
    response: 'on_track',
    resolution: 'on_track',
    escalated: false
  });

  const overdue = getSlaIndicators({
    ...sla,
    responseDeadlineAt: '2026-01-01T00:30:00.000Z',
    resolutionCycles: [{
      ...sla.resolutionCycles[0],
      deadlineAt: '2026-01-01T00:45:00.000Z'
    }]
  }, 'pending', now);
  assert.equal(overdue.response, 'overdue');
  assert.equal(overdue.resolution, 'overdue');

  const breached = getSlaIndicators({
    ...sla,
    firstResponseAt: '2026-01-01T00:40:00.000Z',
    responseBreach: {
      deadlineAt: '2026-01-01T00:30:00.000Z',
      detectedAt: '2026-01-01T00:40:00.000Z'
    },
    resolutionCycles: [{
      ...sla.resolutionCycles[0],
      resolvedAt: '2026-01-01T00:55:00.000Z',
      breach: {
        deadlineAt: '2026-01-01T00:45:00.000Z',
        detectedAt: '2026-01-01T00:50:00.000Z'
      }
    }],
    escalations: [{ reason: 'response' }]
  }, 'resolved', now);
  assert.equal(breached.response, 'breached');
  assert.equal(breached.resolution, 'breached');
  assert.equal(breached.escalated, true);
});

test('reopened tickets display the latest resolution cycle without resetting response state', () => {
  const reopened = getSlaIndicators({
    responseDeadlineAt: '2026-01-01T00:30:00.000Z',
    firstResponseAt: '2026-01-01T00:10:00.000Z',
    responseBreach: null,
    resolutionCycles: [
      { cycleNumber: 1, deadlineAt: '2026-01-01T04:00:00.000Z', resolvedAt: now, breach: null },
      { cycleNumber: 2, deadlineAt: '2026-01-01T05:00:00.000Z', resolvedAt: null, breach: null }
    ],
    escalations: []
  }, 'in_progress', now);
  assert.equal(reopened.response, 'met');
  assert.equal(reopened.resolution, 'on_track');
});
