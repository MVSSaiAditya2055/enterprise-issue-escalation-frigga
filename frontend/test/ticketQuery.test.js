import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTicketQuery } from '../src/utils/ticketQuery.js';

test('ticket query includes filters and safely encodes literal search input', () => {
  const path = buildTicketQuery({
    page: 2,
    limit: 25,
    search: '  vpn [east]  ',
    status: 'pending',
    priority: 'urgent',
    category: 'network',
    assignee: 'unassigned',
    sortBy: 'priority',
    sortOrder: 'desc'
  });
  const query = new URLSearchParams(path.split('?')[1]);

  assert.equal(path.startsWith('/tickets?'), true);
  assert.equal(query.get('page'), '2');
  assert.equal(query.get('limit'), '25');
  assert.equal(query.get('search'), 'vpn [east]');
  assert.equal(query.get('status'), 'pending');
  assert.equal(query.get('priority'), 'urgent');
  assert.equal(query.get('category'), 'network');
  assert.equal(query.get('assignee'), 'unassigned');
  assert.equal(query.get('sortBy'), 'priority');
  assert.equal(query.get('sortOrder'), 'desc');
});

test('ticket query omits unset filters while preserving backward-compatible pagination', () => {
  assert.equal(buildTicketQuery({ page: 1, limit: 25 }), '/tickets?page=1&limit=25');
});
