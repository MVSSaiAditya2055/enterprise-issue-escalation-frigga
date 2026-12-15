const assert = require('node:assert/strict');
const test = require('node:test');
const request = require('supertest');
const createApp = require('../src/app');
const { validateLogin, validateRegistration } = require('../src/utils/validation');

test('health endpoint returns the standard success response', async () => {
  const response = await request(createApp()).get('/api/health');

  assert.equal(response.status, 200);
  assert.deepEqual(response.body, {
    success: true,
    data: { status: 'ok' },
    error: null
  });
});

test('unknown API routes return the standard JSON error response', async () => {
  const response = await request(createApp()).get('/api/unknown');

  assert.equal(response.status, 404);
  assert.deepEqual(response.body, {
    success: false,
    data: null,
    error: { message: 'The requested API endpoint was not found.' }
  });
});

test('profile endpoint rejects requests without a bearer token', async () => {
  const response = await request(createApp()).get('/api/auth/me');

  assert.equal(response.status, 401);
  assert.equal(response.body.success, false);
  assert.equal(response.body.data, null);
  assert.equal(response.body.error.message, 'Authentication is required.');
});

test('registration endpoint returns the standard validation error response', async () => {
  const response = await request(createApp())
    .post('/api/auth/register')
    .send({ name: 'Employee', email: 'not-an-email', password: 'long-enough-password' });

  assert.equal(response.status, 400);
  assert.equal(response.body.success, false);
  assert.equal(response.body.data, null);
  assert.match(response.body.error.message, /valid email/i);
});

test('registration validation rejects short passwords and invalid email addresses', () => {
  assert.match(validateRegistration({ name: 'Employee', email: 'bad-email', password: 'short' }), /valid email/i);
  assert.match(validateRegistration({ name: 'Employee', email: 'person@example.com', password: 'short' }), /password/i);
  assert.equal(validateRegistration({ name: 'Employee', email: 'person@example.com', password: 'safe-pass-123' }), null);
});

test('login validation requires a valid email and a password', () => {
  assert.match(validateLogin({ email: 'bad-email', password: 'anything' }), /valid email/i);
  assert.match(validateLogin({ email: 'person@example.com', password: '' }), /password/i);
  assert.equal(validateLogin({ email: 'person@example.com', password: 'anything' }), null);
});
