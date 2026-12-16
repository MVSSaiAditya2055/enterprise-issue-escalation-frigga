const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const test = require('node:test');
const {
  aggregationVisibilityFilter,
  visibilityFilter
} = require('../src/utils/ticketAccess');

test('ordinary and aggregation visibility predicates use ObjectIds for every scoped role', () => {
  const userId = '65f012345678901234567890';
  const objectId = new mongoose.Types.ObjectId(userId);

  assert.deepEqual(visibilityFilter({ _id: userId, role: 'employee' }), {
    createdBy: objectId
  });
  assert.deepEqual(aggregationVisibilityFilter({ _id: userId, role: 'employee' }), {
    createdBy: objectId
  });
  assert.deepEqual(aggregationVisibilityFilter({ _id: userId, role: 'support_agent' }), {
    $or: [{ assignee: objectId }, { createdBy: objectId }]
  });
  assert.deepEqual(aggregationVisibilityFilter({ _id: userId, role: 'support_manager' }), {});
});

test('invalid authenticated identities fail clearly when building a ticket scope', () => {
  assert.throws(
    () => aggregationVisibilityFilter({ _id: 'not-an-object-id', role: 'employee' }),
    /valid MongoDB ObjectId/
  );
});

test('unknown authenticated roles fail closed for ticket visibility and detail access', () => {
  const unsupportedUser = { _id: '65f012345678901234567890', role: 'auditor' };
  assert.throws(() => visibilityFilter(unsupportedUser), { statusCode: 403 });
  assert.throws(() => aggregationVisibilityFilter(unsupportedUser), { statusCode: 403 });
});
