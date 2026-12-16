const assert = require('node:assert/strict');
const test = require('node:test');
const mongoose = require('mongoose');
const AuditLog = require('../src/models/AuditLog');
const { createAuditIntent } = require('../src/utils/auditEvents');
const { toPublicAuditRecord } = require('../src/services/auditService');
const { validateAuditLogQuery } = require('../src/utils/validation');

test('audit event builder stores only allowlisted values and excludes free-form content', async () => {
  const actorId = new mongoose.Types.ObjectId();
  const intent = createAuditIntent({
    action: 'ticket.content_updated',
    actorType: 'authenticated_user',
    actorId,
    resourceType: 'ticket',
    resourceId: 'RN-0123456789ABCDEFG',
    changedFields: ['title', 'description', 'priority'],
    changes: [{ field: 'priority', previous: 'low', next: 'urgent' }]
  });

  assert.equal(intent.actorId, actorId.toString());
  assert.deepEqual(intent.changedFields, ['title', 'description', 'priority']);
  assert.deepEqual(intent.changes, [{ field: 'priority', previous: 'low', next: 'urgent' }]);
  assert.equal(JSON.stringify(intent).includes('description text'), false);
  await assert.doesNotReject(new AuditLog(intent).validate());
  assert.throws(() => createAuditIntent({
    action: 'ticket.content_updated',
    actorType: 'authenticated_user',
    actorId,
    resourceType: 'ticket',
    resourceId: 'RN-0123456789ABCDEFG',
    changes: [{ field: 'passwordHash', previous: 'secret', next: 'secret' }]
  }), /not allowlisted/);
});

test('public audit records omit event keys and retain only safe structured details', () => {
  const record = toPublicAuditRecord({
    _id: new mongoose.Types.ObjectId(),
    eventKey: 'private-dedup-key',
    action: 'comment.internal_note_created',
    actorType: 'authenticated_user',
    actorId: new mongoose.Types.ObjectId().toString(),
    resourceType: 'comment',
    resourceId: new mongoose.Types.ObjectId().toString(),
    occurredAt: new Date('2026-01-01T00:00:00.000Z'),
    outcome: 'success',
    changes: [],
    changedFields: [],
    context: { source: 'api', reason: null }
  });

  assert.equal(Object.hasOwn(record, 'eventKey'), false);
  assert.equal(JSON.stringify(record).includes('private-dedup-key'), false);
  assert.equal(record.context.source, 'api');
});

test('audit list query validation rejects unsupported, malformed, and unbounded offsets', () => {
  assert.equal(validateAuditLogQuery({
    action: 'ticket.created',
    resourceType: 'ticket',
    actorId: '65f012345678901234567890',
    resourceId: 'RN-0123456789ABCDEFG',
    from: '2026-12-01',
    to: '2026-12-16',
    page: '2',
    limit: '50'
  }), null);
  assert.match(validateAuditLogQuery({ password: 'never-accepted' }), /Unsupported/);
  assert.match(validateAuditLogQuery({ from: '2026-02-31' }), /valid UTC date/);
  assert.match(validateAuditLogQuery({ page: '500', limit: '25' }), /offset/);
});
