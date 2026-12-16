const assert = require('node:assert/strict');
const test = require('node:test');
const {
  validateTicketCreation,
  validateEligibleAssigneeListQuery,
  validateTicketId,
  validateTicketAssignment,
  validateTicketListQuery,
  validateSlaPolicyUpdate,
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
  assert.equal(validateTicketUpdate({ title: 'Updated title', expectedVersion: 0 }), null);
  assert.match(validateTicketUpdate({}), /only/i);
  assert.match(validateTicketUpdate({ title: 'Updated title' }), /expectedVersion/i);
  assert.match(validateTicketUpdate({ title: 'Updated title', expectedVersion: -1 }), /expectedVersion/i);
  assert.match(validateTicketUpdate({ title: 'Updated title', expectedVersion: 0, status: 'closed' }), /only/i);
  assert.match(validateTicketUpdate({ title: 'Updated title', expectedVersion: 0, createdBy: 'another-user' }), /only/i);
  assert.match(validateTicketUpdate({ title: 'Updated title', expectedVersion: 0, assignee: null }), /only/i);
  assert.match(validateTicketUpdate({ title: 'Updated title', expectedVersion: 0, activities: [] }), /only/i);
});

test('status updates accept exactly one known status', () => {
  assert.equal(validateTicketStatusUpdate({ status: 'resolved', expectedVersion: 0 }), null);
  assert.equal(validateTicketStatusUpdate({ status: 'pending', expectedVersion: 1 }), null);
  assert.match(validateTicketStatusUpdate(null), /object/i);
  assert.match(validateTicketStatusUpdate({ status: 'unknown', expectedVersion: 0 }), /status/i);
  assert.match(validateTicketStatusUpdate({ status: 'open', expectedVersion: 0, title: 'Injected' }), /only/i);
  assert.match(validateTicketStatusUpdate({ status: 'resolved' }), /expectedVersion/i);
});

test('assignment requires a valid agent ID and non-negative expected version', () => {
  assert.equal(validateTicketAssignment({ assigneeId: '0123456789abcdef01234567', expectedVersion: 0 }), null);
  assert.match(validateTicketAssignment(null), /object/i);
  assert.match(validateTicketAssignment({ assigneeId: 'invalid', expectedVersion: 0 }), /ID/i);
  assert.match(validateTicketAssignment({ assigneeId: '0123456789abcdef01234567', expectedVersion: -1 }), /expectedVersion/i);
  assert.match(validateTicketAssignment({ assigneeId: '0123456789abcdef01234567', expectedVersion: 0, activities: [] }), /only/i);
});

test('SLA policy updates accept bounded integer durations and a version only', () => {
  const validPolicy = {
    responseTimeMinutes: 30,
    resolutionTimeMinutes: 240,
    expectedVersion: 0
  };
  assert.equal(validateSlaPolicyUpdate(validPolicy), null);
  assert.match(validateSlaPolicyUpdate(null), /object/i);
  assert.match(validateSlaPolicyUpdate({ ...validPolicy, responseTimeMinutes: 0 }), /between 1/i);
  assert.match(validateSlaPolicyUpdate({ ...validPolicy, resolutionTimeMinutes: 525601 }), /between 1/i);
  assert.match(validateSlaPolicyUpdate({ ...validPolicy, responseTimeMinutes: 1.5 }), /integer/i);
  assert.match(validateSlaPolicyUpdate({ ...validPolicy, expectedVersion: -1 }), /expectedVersion/i);
  assert.match(validateSlaPolicyUpdate({ ...validPolicy, sla: {} }), /only/i);
});

test('ticket IDs and pagination reject malformed and unsafe values', () => {
  assert.equal(validateTicketId('RN-0123456789ABCDEFGH'), 'A valid ticket ID is required.');
  assert.equal(validateTicketId('RN-0123456789ABCDEF'), null);
  assert.equal(validateTicketListQuery({ page: '2', limit: '100' }), null);
  assert.equal(validateTicketListQuery({
    search: 'vpn.$',
    status: 'pending',
    priority: 'urgent',
    category: 'network',
    assignee: 'unassigned',
    sortBy: 'priority',
    sortOrder: 'desc'
  }), null);
  assert.equal(validateTicketListQuery({
    assignee: '0123456789abcdef01234567',
    sortBy: 'updatedAt',
    sortOrder: 'asc'
  }), null);
  assert.match(validateTicketListQuery({ page: ['1'] }), /strings/i);
  assert.match(validateTicketListQuery({ page: '9007199254740992' }), /safe/i);
  assert.match(validateTicketListQuery({ page: '9007199254740991', limit: '100' }), /offset/i);
  assert.match(validateTicketListQuery({ limit: '101' }), /between 1 and 100/i);
  assert.match(validateTicketListQuery({ sort: 'createdAt' }), /unsupported/i);
  assert.match(validateTicketListQuery({ search: 'x'.repeat(101) }), /100 characters/i);
  assert.match(validateTicketListQuery({ search: ['unsafe'] }), /strings/i);
  assert.match(validateTicketListQuery({ status: 'deleted' }), /status/i);
  assert.match(validateTicketListQuery({ priority: 'critical' }), /priority/i);
  assert.match(validateTicketListQuery({ category: 'secret' }), /category/i);
  assert.match(validateTicketListQuery({ assignee: '$ne' }), /assignee/i);
  assert.match(validateTicketListQuery({ sortBy: 'passwordHash' }), /sortBy/i);
  assert.match(validateTicketListQuery({ sortOrder: 'sideways' }), /sortOrder/i);
  assert.equal(validateEligibleAssigneeListQuery({ page: '1', limit: '50' }), null);
  assert.match(validateEligibleAssigneeListQuery({ page: '0' }), /safe/i);
});
