const DEFAULT_SLA_MONITOR_INTERVAL_MS = 60_000;
const MIN_SLA_MONITOR_INTERVAL_MS = 1_000;
const MAX_SLA_MONITOR_INTERVAL_MS = 3_600_000;

function getSlaMonitorInterval(environment = process.env) {
  const rawValue = environment.SLA_MONITOR_INTERVAL_MS;
  if (rawValue === undefined || rawValue === '') return DEFAULT_SLA_MONITOR_INTERVAL_MS;

  const interval = Number(rawValue);
  if (!Number.isSafeInteger(interval)
    || interval < MIN_SLA_MONITOR_INTERVAL_MS
    || interval > MAX_SLA_MONITOR_INTERVAL_MS) {
    throw new Error(
      `SLA_MONITOR_INTERVAL_MS must be an integer between ${MIN_SLA_MONITOR_INTERVAL_MS} and ${MAX_SLA_MONITOR_INTERVAL_MS}.`
    );
  }
  return interval;
}

module.exports = {
  DEFAULT_SLA_MONITOR_INTERVAL_MS,
  getSlaMonitorInterval
};
