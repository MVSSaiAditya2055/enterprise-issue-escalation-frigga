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

test('readiness is independent from the unchanged liveness health contract', async () => {
  const app = createApp({ readiness: () => false });
  const [health, readiness] = await Promise.all([
    request(app).get('/api/health'),
    request(app).get('/api/ready')
  ]);
  assert.equal(health.status, 200);
  assert.deepEqual(health.body.data, { status: 'ok' });
  assert.equal(readiness.status, 503);
  assert.deepEqual(readiness.body.data, { status: 'not_ready' });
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

test('auth endpoints return validation responses for null and array JSON bodies', async () => {
  const app = createApp();
  for (const body of [null, [], ['not', 'an', 'object']]) {
    const registration = await request(app).post('/api/auth/register').send(body);
    const login = await request(app).post('/api/auth/login').send(body);
    assert.equal(registration.status, 400);
    assert.equal(login.status, 400);
    assert.equal(registration.body.success, false);
    assert.equal(login.body.success, false);
  }
});

test('malformed JSON receives a stable 400 response on auth and admin endpoints', async () => {
  const app = createApp();
  for (const endpoint of ['/api/auth/register', '/api/auth/login', '/api/admin/users']) {
    const response = await request(app)
      .post(endpoint)
      .set('Content-Type', 'application/json')
      .send('{"name":');

    assert.equal(response.status, 400);
    assert.deepEqual(response.body, {
      success: false,
      data: null,
      error: { message: 'The request body contains invalid JSON.' }
    });
  }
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
