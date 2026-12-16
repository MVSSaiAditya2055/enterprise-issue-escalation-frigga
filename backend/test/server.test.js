const assert = require('node:assert/strict');
const test = require('node:test');
const { validateEnvironment } = require('../src/config/environment');
const { startServer } = require('../src/server');

const validEnvironment = {
  JWT_SECRET: 'test-secret-with-more-than-thirty-two-characters',
  MONGODB_URI: 'mongodb://localhost/resolvenow_test',
  PORT: '4000'
};

function fakeWorker(name, events, stop = async () => {}) {
  return {
    start() { events.push(`${name}:start`); },
    stop() {
      events.push(`${name}:stop`);
      return stop();
    }
  };
}

function fakeServer(events) {
  return {
    listening: true,
    on() {},
    close(callback) {
      events.push('server:close');
      this.listening = false;
      callback();
    },
    closeIdleConnections() { events.push('server:idle-close'); },
    closeAllConnections() { events.push('server:all-close'); }
  };
}

function fakeProcess() {
  return {
    exitCode: 0,
    handlers: new Map(),
    once(event, callback) { this.handlers.set(event, callback); },
    exit(code) { this.exitCode = code; }
  };
}

test('environment validation rejects weak or malformed critical configuration', () => {
  assert.throws(() => validateEnvironment({ ...validEnvironment, JWT_SECRET: 'short' }), /JWT_SECRET/);
  assert.throws(() => validateEnvironment({ ...validEnvironment, MONGODB_URI: 'https://db.example' }), /MONGODB_URI/);
  assert.throws(() => validateEnvironment({ ...validEnvironment, PORT: '0' }), /PORT/);
});

test('server shutdown is idempotent and drains workers before disconnecting', async () => {
  const events = [];
  const processTarget = fakeProcess();
  const mongooseInstance = {
    connection: { readyState: 0 },
    async disconnect() {
      events.push('database:disconnect');
      this.connection.readyState = 0;
    }
  };
  let appReadiness;
  const workerFactory = (name) => () => fakeWorker(name, events);
  const { shutdown, server } = await startServer({
    environment: validEnvironment,
    mongooseInstance,
    processTarget,
    logger: { info: () => {}, error: () => {} },
    initializeDatabase: async () => { mongooseInstance.connection.readyState = 1; },
    createApp: (options) => { appReadiness = options.readiness; return {}; },
    listen: async () => fakeServer(events),
    createSlaMonitor: workerFactory('sla'),
    createNotificationDispatcher: workerFactory('notification'),
    createAuditDispatcher: workerFactory('audit')
  });

  assert.equal(appReadiness(), true);
  assert.deepEqual(await Promise.all([shutdown('SIGTERM'), shutdown('SIGINT')]), [
    { clean: true },
    { clean: true }
  ]);
  assert.equal(appReadiness(), false);
  assert.equal(server.listening, false);
  assert.ok(events.indexOf('audit:stop') < events.indexOf('database:disconnect'));
  assert.equal(events.filter((event) => event === 'server:close').length, 1);
  assert.equal(processTarget.exitCode, 0);
});

test('startup failure stops initialized workers and closes the database connection', async () => {
  const events = [];
  const processTarget = fakeProcess();
  const mongooseInstance = {
    connection: { readyState: 0 },
    async disconnect() {
      events.push('database:disconnect');
      this.connection.readyState = 0;
    }
  };
  await assert.rejects(startServer({
    environment: validEnvironment,
    mongooseInstance,
    processTarget,
    shutdownTimeoutMs: 200,
    logger: { info: () => {}, error: () => {} },
    initializeDatabase: async () => { mongooseInstance.connection.readyState = 1; },
    createApp: () => ({}),
    listen: async () => { throw new Error('injected listener failure'); },
    createSlaMonitor: () => fakeWorker('sla', events),
    createNotificationDispatcher: () => fakeWorker('notification', events),
    createAuditDispatcher: () => fakeWorker('audit', events)
  }), /injected listener failure/);

  assert.ok(events.includes('sla:stop'));
  assert.ok(events.includes('notification:stop'));
  assert.ok(events.includes('audit:stop'));
  assert.ok(events.includes('database:disconnect'));
  assert.equal(mongooseInstance.connection.readyState, 0);
});

test('startup cleanup forces termination after a stalled worker drain', async () => {
  const events = [];
  const processTarget = fakeProcess();
  const mongooseInstance = {
    connection: { readyState: 0 },
    async disconnect() {
      events.push('database:disconnect');
      this.connection.readyState = 0;
    }
  };
  const startedAt = Date.now();
  await assert.rejects(startServer({
    environment: validEnvironment,
    mongooseInstance,
    processTarget,
    shutdownTimeoutMs: 90,
    logger: { info: () => {}, error: () => {} },
    initializeDatabase: async () => { mongooseInstance.connection.readyState = 1; },
    createApp: () => ({}),
    listen: async () => { throw new Error('injected listener failure'); },
    createSlaMonitor: () => fakeWorker('sla', events),
    createNotificationDispatcher: () => fakeWorker('notification', events),
    createAuditDispatcher: () => fakeWorker('audit', events, () => new Promise(() => {}))
  }), /injected listener failure/);

  assert.ok(Date.now() - startedAt < 500);
  assert.equal(processTarget.exitCode, 1);
  assert.ok(events.includes('database:disconnect'));
  assert.equal(mongooseInstance.connection.readyState, 0);
});

test('shutdown bounds time spent waiting for a stalled background worker', async () => {
  const events = [];
  const processTarget = fakeProcess();
  const mongooseInstance = {
    connection: { readyState: 0 },
    async disconnect() { this.connection.readyState = 0; }
  };
  const neverStops = () => new Promise(() => {});
  const { shutdown } = await startServer({
    environment: validEnvironment,
    mongooseInstance,
    processTarget,
    shutdownTimeoutMs: 90,
    logger: { info: () => {}, error: () => {} },
    initializeDatabase: async () => { mongooseInstance.connection.readyState = 1; },
    createApp: () => ({}),
    listen: async () => fakeServer(events),
    createSlaMonitor: () => fakeWorker('sla', events, neverStops),
    createNotificationDispatcher: () => fakeWorker('notification', events),
    createAuditDispatcher: () => fakeWorker('audit', events)
  });

  const startedAt = Date.now();
  assert.deepEqual(await shutdown('SIGTERM'), { clean: false });
  assert.ok(Date.now() - startedAt < 500);
  assert.equal(processTarget.exitCode, 1);
  assert.ok(events.includes('server:all-close'));
  assert.equal(mongooseInstance.connection.readyState, 0);
});
