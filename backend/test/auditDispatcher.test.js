const assert = require('node:assert/strict');
const test = require('node:test');
const { createAuditDispatcher } = require('../src/services/auditDispatcher');

test('audit dispatcher coalesces overlapping scans and drains on stop', async () => {
  let release;
  let runs = 0;
  let cleared = false;
  const pending = new Promise((resolve) => { release = resolve; });
  const dispatcher = createAuditDispatcher({
    intervalMs: 1000,
    scan: async () => {
      runs += 1;
      await pending;
    },
    setIntervalFn: () => ({ unref() {} }),
    clearIntervalFn: () => { cleared = true; }
  });
  dispatcher.start();
  await Promise.resolve();
  const run = dispatcher.runOnce();
  assert.equal(run, dispatcher.runOnce());
  assert.equal(runs, 1);
  const stopping = dispatcher.stop();
  release();
  await stopping;
  assert.equal(cleared, true);
  assert.deepEqual(await dispatcher.runOnce(), { stopped: true });
});

test('audit dispatcher recovers after a failed scan', async () => {
  const errors = [];
  let runs = 0;
  const dispatcher = createAuditDispatcher({
    intervalMs: 1000,
    scan: async () => {
      runs += 1;
      if (runs === 1) throw new Error('injected scan failure');
      return { processed: 1, failed: 0 };
    },
    logger: { error: (...args) => errors.push(args) }
  });
  assert.ok((await dispatcher.runOnce()).error);
  assert.equal(errors.length, 1);
  assert.deepEqual(await dispatcher.runOnce(), { processed: 1, failed: 0 });
  await dispatcher.stop();
});
