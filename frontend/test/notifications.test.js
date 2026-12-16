import assert from 'node:assert/strict';
import test from 'node:test';
import { canCreateInternalNote, notificationTicketPath } from '../src/utils/notifications.js';

test('internal-note control is limited to support staff on open tickets', () => {
  for (const role of ['administrator', 'support_manager', 'support_agent']) {
    assert.equal(canCreateInternalNote(role, 'assigned'), true);
    assert.equal(canCreateInternalNote(role, 'closed'), false);
  }
  assert.equal(canCreateInternalNote('employee', 'open'), false);
  assert.equal(canCreateInternalNote('unknown', 'open'), false);
});

test('notification ticket navigation safely builds paths for related tickets', () => {
  assert.equal(
    notificationTicketPath({ ticketId: 'RN-0123456789ABCDEF' }),
    '/tickets/RN-0123456789ABCDEF'
  );
  assert.equal(notificationTicketPath({ ticketId: 'ticket/42' }), '/tickets/ticket%2F42');
  assert.equal(notificationTicketPath({}), null);
});
