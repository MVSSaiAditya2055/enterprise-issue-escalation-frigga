const assert = require('node:assert/strict');
const test = require('node:test');
const authorizeRoles = require('../src/middleware/authorizeRoles');
const AppError = require('../src/utils/AppError');

function runMiddleware(user, ...roles) {
  let forwardedError;
  let nextCalled = false;
  authorizeRoles(...roles)({ user }, {}, (error) => {
    forwardedError = error;
    nextCalled = true;
  });
  return { forwardedError, nextCalled };
}

test('role authorization returns 401 when authentication did not set a user', () => {
  const { forwardedError, nextCalled } = runMiddleware(undefined, 'administrator');

  assert.equal(nextCalled, true);
  assert.ok(forwardedError instanceof AppError);
  assert.equal(forwardedError.statusCode, 401);
});

test('role authorization returns 403 to an authenticated user without an allowed role', () => {
  const { forwardedError, nextCalled } = runMiddleware({ role: 'employee' }, 'administrator');

  assert.equal(nextCalled, true);
  assert.equal(forwardedError.statusCode, 403);
});

test('role authorization allows an authenticated user with an allowed role', () => {
  const { forwardedError, nextCalled } = runMiddleware({ role: 'administrator' }, 'administrator');

  assert.equal(nextCalled, true);
  assert.equal(forwardedError, undefined);
});
