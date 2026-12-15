const assert = require('node:assert/strict');
const test = require('node:test');
const {
  validateAdminUserCreation,
  validateAdminUserUpdate,
  validateLogin,
  validateRegistration,
  validateUserListQuery
} = require('../src/utils/validation');

test('registration, login, and admin creation reject null and array bodies safely', () => {
  for (const body of [null, [], ['unexpected'], '{"invalid-json"', 'unexpected']) {
    assert.match(validateRegistration(body), /object is required/);
    assert.match(validateLogin(body), /object is required/);
    assert.match(validateAdminUserCreation(body), /object is required/);
  }
});

test('new passwords enforce bcrypt UTF-8 byte limit while login keeps compatibility', () => {
  const base = { name: 'User', email: 'user@example.com' };
  const passwordAtLimit = '😀'.repeat(18);
  const passwordOverLimit = `${passwordAtLimit}a`;

  assert.equal(Buffer.byteLength(passwordAtLimit, 'utf8'), 72);
  assert.equal(validateRegistration({ ...base, password: passwordAtLimit }), null);
  assert.match(validateRegistration({ ...base, password: passwordOverLimit }), /72 UTF-8 bytes/);
  assert.equal(validateAdminUserCreation({ ...base, password: passwordAtLimit, role: 'support_agent' }), null);
  assert.match(validateAdminUserCreation({ ...base, password: passwordOverLimit, role: 'support_agent' }), /72 UTF-8 bytes/);
  assert.equal(validateLogin({ email: base.email, password: passwordOverLimit }), null);
});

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

test('pagination rejects non-string values, unsafe integers, and unsafe offsets', () => {
  assert.match(validateUserListQuery({ page: ['2'] }), /query parameters must be strings/);
  assert.match(validateUserListQuery({ limit: 25 }), /query parameters must be strings/);
  assert.match(validateUserListQuery({ page: '9007199254740992' }), /safe positive integer/);
  assert.match(validateUserListQuery({ page: '9007199254740991' }), /offset is too large/);
  assert.equal(validateUserListQuery({ page: '90071992547409', limit: '100' }), null);
});
