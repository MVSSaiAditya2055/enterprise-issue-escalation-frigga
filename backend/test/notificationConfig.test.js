const assert = require('node:assert/strict');
const test = require('node:test');
const {
  DEFAULT_NOTIFICATION_DISPATCH_INTERVAL_MS,
  getNotificationDispatchInterval
} = require('../src/config/notifications');

test('notification dispatcher interval defaults to thirty seconds', () => {
  assert.equal(getNotificationDispatchInterval({}), DEFAULT_NOTIFICATION_DISPATCH_INTERVAL_MS);
  assert.equal(getNotificationDispatchInterval({ NOTIFICATION_DISPATCH_INTERVAL_MS: '' }), 30_000);
});

test('notification dispatcher interval accepts bounded whole milliseconds', () => {
  assert.equal(
    getNotificationDispatchInterval({ NOTIFICATION_DISPATCH_INTERVAL_MS: '1000' }),
    1000
  );
  assert.equal(
    getNotificationDispatchInterval({ NOTIFICATION_DISPATCH_INTERVAL_MS: '3600000' }),
    3_600_000
  );
});

test('notification dispatcher interval rejects non-integers and out-of-range values', () => {
  for (const value of ['0', '999', '3600001', '1.5', 'many']) {
    assert.throws(
      () => getNotificationDispatchInterval({ NOTIFICATION_DISPATCH_INTERVAL_MS: value }),
      /NOTIFICATION_DISPATCH_INTERVAL_MS/
    );
  }
});
