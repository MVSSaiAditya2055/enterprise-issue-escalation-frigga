const assert = require('node:assert/strict');
const test = require('node:test');
const { createNotificationDispatcher } = require('../src/services/notificationDispatcher');

test('notification dispatcher coalesces overlapping runs and waits on shutdown', async () => {
  let release;
  let runs = 0;
  let timerCleared = false;
  const pending = new Promise((resolve) => { release = resolve; });
  const dispatcher = createNotificationDispatcher({
    intervalMs: 1000,
    scan: async () => {
      runs += 1;
      await pending;
    },
    setIntervalFn: () => ({ unref() {} }),
    clearIntervalFn: () => { timerCleared = true; }
  });
  dispatcher.start();
  await Promise.resolve();
  const first = dispatcher.runOnce();
  assert.equal(first, dispatcher.runOnce());
  assert.equal(runs, 1);
  let stopped = false;
  const stopping = dispatcher.stop().then(() => { stopped = true; });
  await Promise.resolve();
  assert.equal(stopped, false);
  release();
  await stopping;
  assert.equal(timerCleared, true);
  assert.deepEqual(await dispatcher.runOnce(), { stopped: true });
});

test('notification dispatcher recovers from a scan error on a later run', async () => {
  const errors = [];
  let runs = 0;
  const dispatcher = createNotificationDispatcher({
    intervalMs: 1000,
    scan: async () => {
      runs += 1;
      if (runs === 1) throw new Error('injected dispatcher failure');
      return { processed: 1, failed: 0 };
    },
    logger: { error: (...args) => errors.push(args) }
  });
  assert.ok((await dispatcher.runOnce()).error);
  assert.equal(errors.length, 1);
  assert.deepEqual(await dispatcher.runOnce(), { processed: 1, failed: 0 });
  await dispatcher.stop();
});
