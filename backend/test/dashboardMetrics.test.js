const assert = require('node:assert/strict');
const test = require('node:test');
const { obligationSummary } = require('../src/services/dashboardService');

test('SLA obligation states remain mutually exclusive and completed compliance excludes pending', () => {
  const response = obligationSummary([
    { _id: 'completed-on-time', count: 2 },
    { _id: 'completed-late', count: 1 },
    { _id: 'outstanding-pending', count: 3, approaching: 1 },
    { _id: 'outstanding-overdue', count: 2 }
  ]);

  assert.deepEqual(response, {
    completedOnTime: 2,
    completedLate: 1,
    completed: 3,
    outstandingPending: 3,
    outstandingOverdue: 2,
    approaching: 1,
    complianceRate: 2 / 3
  });
});

test('SLA compliance is unavailable when there are no completed obligations', () => {
  assert.deepEqual(obligationSummary([
    { _id: 'outstanding-pending', count: 4, approaching: 2 },
    { _id: 'outstanding-overdue', count: 1 }
  ]), {
    completedOnTime: 0,
    completedLate: 0,
    completed: 0,
    outstandingPending: 4,
    outstandingOverdue: 1,
    approaching: 2,
    complianceRate: null
  });
});
