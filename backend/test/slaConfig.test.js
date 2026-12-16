const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DEFAULT_SLA_MONITOR_INTERVAL_MS,
  getSlaMonitorInterval
} = require('../src/config/sla');

test('SLA monitor interval defaults to one minute', () => {
  assert.equal(getSlaMonitorInterval({}), DEFAULT_SLA_MONITOR_INTERVAL_MS);
});

test('SLA monitor interval accepts configured bounded whole milliseconds', () => {
  assert.equal(getSlaMonitorInterval({ SLA_MONITOR_INTERVAL_MS: '5000' }), 5000);
});

test('SLA monitor interval rejects non-integers and out-of-range values', () => {
  for (const invalid of ['0', '500.5', 'not-a-number', '3600001']) {
    assert.throws(
      () => getSlaMonitorInterval({ SLA_MONITOR_INTERVAL_MS: invalid }),
      /SLA_MONITOR_INTERVAL_MS/
    );
  }
});
