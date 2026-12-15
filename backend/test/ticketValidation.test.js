const assert = require('node:assert/strict');
const test = require('node:test');
const {
  validateTicketCreation,
  validateTicketId,
  validateTicketListQuery,
  validateTicketStatusUpdate,
  validateTicketUpdate
} = require('../src/utils/validation');

const validTicket = {
  title: 'Cannot access account',
  description: 'The account login is failing.',
  category: 'account_access',
  priority: 'high'
};

test('ticket creation requires valid content and rejects protected or unknown fields', () => {
  assert.equal(validateTicketCreation(validTicket), null);
  assert.match(validateTicketCreation(null), /object/i);
  assert.match(validateTicketCreation([]), /object/i);
  assert.match(validateTicketCreation({ ...validTicket, status: 'resolved' }), /only/i);
  assert.match(validateTicketCreation({ ...validTicket, createdBy: 'user-id' }), /only/i);
  assert.match(validateTicketCreation({ ...validTicket, assignee: 'user-id' }), /only/i);
  assert.match(validateTicketCreation({ ...validTicket, ticketId: 'RN-123' }), /only/i);
  assert.match(validateTicketCreation({ ...validTicket, title: '  ' }), /title/i);
  assert.match(validateTicketCreation({ ...validTicket, description: 'x'.repeat(10001) }), /description/i);
  assert.match(validateTicketCreation({ ...validTicket, category: 'other; $where' }), /category/i);
  assert.match(validateTicketCreation({ ...validTicket, priority: 'immediate' }), /priority/i);
  assert.match(validateTicketCreation({ title: validTicket.title }), /description/i);
});

test('ticket edits accept non-empty content fields only', () => {
  assert.equal(validateTicketUpdate({ title: 'Updated title' }), null);
  assert.match(validateTicketUpdate({}), /only/i);
  assert.match(validateTicketUpdate({ status: 'closed' }), /only/i);
  assert.match(validateTicketUpdate({ createdBy: 'another-user' }), /only/i);
  assert.match(validateTicketUpdate({ assignee: null }), /only/i);
});

test('status updates accept exactly one known status', () => {
  assert.equal(validateTicketStatusUpdate({ status: 'resolved' }), null);
  assert.match(validateTicketStatusUpdate(null), /object/i);
  assert.match(validateTicketStatusUpdate({ status: 'unknown' }), /status/i);
  assert.match(validateTicketStatusUpdate({ status: 'open', title: 'Injected' }), /only/i);
});

test('ticket IDs and pagination reject malformed and unsafe values', () => {
  assert.equal(validateTicketId('RN-0123456789ABCDEFGH'), 'A valid ticket ID is required.');
  assert.equal(validateTicketId('RN-0123456789ABCDEF'), null);
  assert.equal(validateTicketListQuery({ page: '2', limit: '100' }), null);
  assert.match(validateTicketListQuery({ page: ['1'] }), /strings/i);
  assert.match(validateTicketListQuery({ page: '9007199254740992' }), /safe/i);
  assert.match(validateTicketListQuery({ page: '9007199254740991', limit: '100' }), /offset/i);
  assert.match(validateTicketListQuery({ limit: '101' }), /between 1 and 100/i);
  assert.match(validateTicketListQuery({ sort: 'createdAt' }), /unsupported/i);
});
