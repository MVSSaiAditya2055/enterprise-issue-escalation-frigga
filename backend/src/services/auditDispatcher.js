const { scanPendingAuditIntents } = require('./auditService');
const { operationalLogger } = require('../utils/operationalLogger');

function createAuditDispatcher({
  intervalMs,
  logger = operationalLogger,
  scan = scanPendingAuditIntents,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval
}) {
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 1) {
    throw new TypeError('A positive integer audit dispatch interval is required.');
  }
  let timer = null;
  let inFlight = null;
  let stopped = false;

  function runOnce() {
    if (stopped) return Promise.resolve({ stopped: true });
    if (inFlight) return inFlight;
    inFlight = Promise.resolve()
      .then(() => scan(logger))
      .catch((error) => {
        logger.error('audit_dispatch_run_failed', error, { component: 'audit_dispatcher' });
        return { error };
      })
      .finally(() => { inFlight = null; });
    return inFlight;
  }

  function start() {
    if (timer) return;
    stopped = false;
    timer = setIntervalFn(() => { void runOnce(); }, intervalMs);
    timer.unref?.();
    void runOnce();
  }

  async function stop() {
    stopped = true;
    if (timer) clearIntervalFn(timer);
    timer = null;
    if (inFlight) await inFlight;
  }

  return { runOnce, start, stop };
}

module.exports = { createAuditDispatcher };
