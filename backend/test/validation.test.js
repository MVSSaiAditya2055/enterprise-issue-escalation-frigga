const assert = require('node:assert/strict');
const test = require('node:test');
const {
  validateAdminUserCreation,
  validateAdminUserUpdate,
  validateUserListQuery
} = require('../src/utils/validation');

test('admin account creation accepts only support roles', () => {
  const base = { name: 'Support User', email: 'support@example.com', password: 'valid-pass-123' };
  assert.equal(validateAdminUserCreation({ ...base, role: 'support_agent' }), null);
  assert.match(validateAdminUserCreation({ ...base, role: 'administrator' }), /support_manager or support_agent/);
});

test('user updates reject unknown fields and combined admin promotion/deactivation', () => {
  assert.match(validateAdminUserUpdate({ password: 'ignored' }), /role and\/or isActive only/);
  assert.match(validateAdminUserUpdate({ role: 'administrator', isActive: false }), /same request/);
  assert.equal(validateAdminUserUpdate({ role: 'administrator', isActive: true }), null);
});

test('user list validation bounds pagination and accepts known filters', () => {
  assert.equal(validateUserListQuery({ page: '2', limit: '50', role: 'employee', isActive: 'false' }), null);
  assert.match(validateUserListQuery({ limit: '1000' }), /between 1 and 100/);
  assert.match(validateUserListQuery({ sort: 'passwordHash' }), /Unsupported/);
});
