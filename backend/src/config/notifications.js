const DEFAULT_NOTIFICATION_DISPATCH_INTERVAL_MS = 30_000;
const MIN_NOTIFICATION_DISPATCH_INTERVAL_MS = 1_000;
const MAX_NOTIFICATION_DISPATCH_INTERVAL_MS = 3_600_000;

function getNotificationDispatchInterval(environment = process.env) {
  const rawValue = environment.NOTIFICATION_DISPATCH_INTERVAL_MS;
  if (rawValue === undefined || rawValue === '') {
    return DEFAULT_NOTIFICATION_DISPATCH_INTERVAL_MS;
  }
  const interval = Number(rawValue);
  if (!Number.isSafeInteger(interval)
    || interval < MIN_NOTIFICATION_DISPATCH_INTERVAL_MS
    || interval > MAX_NOTIFICATION_DISPATCH_INTERVAL_MS) {
    throw new Error(
      `NOTIFICATION_DISPATCH_INTERVAL_MS must be an integer between ${MIN_NOTIFICATION_DISPATCH_INTERVAL_MS} and ${MAX_NOTIFICATION_DISPATCH_INTERVAL_MS}.`
    );
  }
  return interval;
}

module.exports = {
  DEFAULT_NOTIFICATION_DISPATCH_INTERVAL_MS,
  getNotificationDispatchInterval
};
