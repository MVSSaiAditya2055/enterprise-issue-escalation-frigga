import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAuditLogQuery, formatAuditLabel } from '../src/utils/auditLog.js';

test('audit query safely encodes supplied filters and omits blank values', () => {
  const path = buildAuditLogQuery({
    page: 2,
    filters: {
      action: 'ticket.content_updated',
      resourceType: 'ticket',
      actorId: '65f012345678901234567890',
      resourceId: 'RN-0123456789ABCDEFG',
      from: '2026-12-01',
      to: ''
    }
  });
  const query = new URLSearchParams(path.split('?')[1]);

  assert.equal(path.startsWith('/admin/audit-logs?'), true);
  assert.equal(query.get('page'), '2');
  assert.equal(query.get('limit'), '25');
  assert.equal(query.get('action'), 'ticket.content_updated');
  assert.equal(query.get('resourceType'), 'ticket');
  assert.equal(query.get('actorId'), '65f012345678901234567890');
  assert.equal(query.get('resourceId'), 'RN-0123456789ABCDEFG');
  assert.equal(query.get('from'), '2026-12-01');
  assert.equal(query.has('to'), false);
});

test('audit labels remain readable without changing stored action values', () => {
  assert.equal(formatAuditLabel('sla.response_breached'), 'sla response breached');
});
