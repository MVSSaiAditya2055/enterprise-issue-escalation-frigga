import test from 'node:test';
import assert from 'node:assert/strict';
import { availableStatusChanges } from '../src/utils/ticketTransitions.js';

test('assigned support agents receive support transitions only for their tickets', () => {
  assert.deepEqual(
    availableStatusChanges('support_agent', 'in_progress', 'agent-1', 'agent-1'),
    ['pending', 'resolved']
  );
  assert.deepEqual(
    availableStatusChanges('support_agent', 'in_progress', 'agent-2', 'agent-1'),
    []
  );
});

test('managers and administrators can reopen and close resolved tickets', () => {
  for (const role of ['support_manager', 'administrator']) {
    assert.deepEqual(
      availableStatusChanges(role, 'resolved', null, 'user-1'),
      ['in_progress', 'closed']
    );
  }
});

test('lifecycle transitions include assignment, pending, and terminal closure', () => {
  assert.deepEqual(availableStatusChanges('support_agent', 'assigned', 'agent-1', 'agent-1'), ['in_progress']);
  assert.deepEqual(availableStatusChanges('support_agent', 'pending', 'agent-1', 'agent-1'), ['in_progress', 'resolved']);
  assert.deepEqual(availableStatusChanges('administrator', 'closed', null, 'admin-1'), []);
});
