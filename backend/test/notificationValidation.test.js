const assert = require('node:assert/strict');
const test = require('node:test');
const {
  validateCommentCreation,
  validateCommentListQuery,
  validateNotificationId,
  validateNotificationListQuery
} = require('../src/utils/validation');

test('comment validation accepts only bounded content and explicit visibility', () => {
  assert.equal(validateCommentCreation({ content: 'A public update', visibility: 'public' }), null);
  assert.equal(validateCommentCreation({ content: 'A note', visibility: 'internal' }), null);
  assert.match(validateCommentCreation({ content: '   ', visibility: 'public' }), /content/);
  assert.match(validateCommentCreation({
    content: 'x'.repeat(5001),
    visibility: 'public'
  }), /5000/);
  assert.match(validateCommentCreation({ content: 'Note', visibility: 'private' }), /Visibility/);
  assert.match(validateCommentCreation({ content: 'Note', visibility: 'public', author: 'x' }), /only/);
  assert.match(validateCommentCreation(null), /object/);
});

test('comment and notification pagination use the shared bounded query contract', () => {
  assert.equal(validateCommentListQuery({ page: '2', limit: '50' }), null);
  assert.equal(validateNotificationListQuery({ page: '1', limit: '25' }), null);
  assert.match(validateCommentListQuery({ limit: '101' }), /between 1 and 100/);
  assert.match(validateNotificationListQuery({ search: 'private' }), /Unsupported/);
  assert.match(validateNotificationListQuery({ page: 'Infinity' }), /safe positive integer/);
});

test('notification identifiers require a MongoDB object ID', () => {
  assert.equal(validateNotificationId('65f012345678901234567890'), null);
  assert.match(validateNotificationId('not-an-id'), /notification ID/);
});
