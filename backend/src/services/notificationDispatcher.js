const { scanPendingNotifications } = require('./notificationService');
const { operationalLogger } = require('../utils/operationalLogger');

function createNotificationDispatcher({
  intervalMs,
  logger = operationalLogger,
  scan = scanPendingNotifications,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval
}) {
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 1) {
    throw new TypeError('A positive integer notification dispatch interval is required.');
  }
  let timer = null;
  let inFlight = null;
  let stopped = false;

  function runOnce() {
    if (stopped) return Promise.resolve({ stopped: true });
    // Share active work across timer and immediate triggers; unique event keys handle cross-process overlap.
    if (inFlight) return inFlight;
    inFlight = Promise.resolve()
      .then(() => scan(logger))
      .catch((error) => {
        logger.error('notification_dispatch_run_failed', error, { component: 'notification_dispatcher' });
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
    // Drain current source events before shutdown disconnects MongoDB.
    if (inFlight) await inFlight;
  }

  return { runOnce, start, stop };
}

module.exports = { createNotificationDispatcher };
