const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');

const AUDIT_ACTIONS = Object.freeze([
  'auth.login.succeeded',
  'auth.login.failed',
  'user.registered',
  'admin.user.created',
  'admin.user.role_changed',
  'admin.user.activated',
  'admin.user.deactivated',
  'admin.bootstrap_provisioned',
  'ticket.created',
  'ticket.content_updated',
  'ticket.assigned',
  'ticket.reassigned',
  'ticket.status_changed',
  'ticket.reopened',
  'ticket.closed',
  'sla.policy_updated',
  'sla.response_breached',
  'sla.resolution_breached',
  'sla.escalated',
  'comment.public_created',
  'comment.internal_note_created'
]);

const RESOURCE_TYPES = Object.freeze([
  'authentication',
  'user',
  'ticket',
  'sla_policy',
  'comment'
]);

const CHANGE_FIELDS = new Set([
  'role',
  'isActive',
  'status',
  'priority',
  'category',
  'assignee',
  'responseTimeMinutes',
  'resolutionTimeMinutes',
  'title',
  'description'
]);

const VALUE_FIELDS = new Set([
  'role',
  'isActive',
  'status',
  'priority',
  'category',
  'assignee',
  'responseTimeMinutes',
  'resolutionTimeMinutes'
]);
const AUDIT_REASONS = new Set(['invalid_credentials_or_inactive', 'response', 'resolution']);

function safeChangeValue(field, value) {
  if (value === null || value === undefined) return value ?? null;
  if (field === 'isActive') return typeof value === 'boolean' ? value : null;
  if (['responseTimeMinutes', 'resolutionTimeMinutes'].includes(field)) {
    return Number.isSafeInteger(value) ? value : null;
  }
  if (field === 'assignee') {
    return normalizeId(value);
  }
  if (typeof value !== 'string') return null;
  if (field === 'role' && !['administrator', 'support_manager', 'support_agent', 'employee'].includes(value)) return null;
  if (field === 'status' && !['open', 'assigned', 'in_progress', 'pending', 'resolved', 'closed'].includes(value)) return null;
  if (field === 'priority' && !['low', 'medium', 'high', 'urgent'].includes(value)) return null;
  if (field === 'category' && !['account_access', 'hardware', 'software', 'network', 'other'].includes(value)) return null;
  return value;
}

function normalizeId(value) {
  if (value instanceof mongoose.Types.ObjectId) return value.toString();
  const id = value?._id || value?.id || value;
  return typeof id === 'string' || id instanceof mongoose.Types.ObjectId
    ? id.toString()
    : null;
}

function createAuditIntent({
  eventKey = randomUUID(),
  action,
  actorType,
  actorId = null,
  resourceType,
  resourceId = null,
  occurredAt = new Date(),
  outcome = 'success',
  changes = [],
  changedFields = [],
  source = 'api',
  reason = null,
  cycleNumber = null,
  deadlineAt = null,
  detectedAt = null,
  parentResourceId = null
}) {
  if (!AUDIT_ACTIONS.includes(action)) throw new TypeError('Unknown audit action.');
  if (!['authenticated_user', 'unauthenticated_actor', 'system'].includes(actorType)) {
    throw new TypeError('Unknown audit actor type.');
  }
  if (!RESOURCE_TYPES.includes(resourceType)) throw new TypeError('Unknown audit resource type.');
  if (!['success', 'failure'].includes(outcome)) throw new TypeError('Unknown audit outcome.');
  if (!['api', 'bootstrap', 'sla_monitor'].includes(source)) throw new TypeError('Unknown audit source.');
  if (reason !== null && !AUDIT_REASONS.has(reason)) throw new TypeError('Audit reason is not allowlisted.');

  const safeChanges = changes.map(({ field, previous, next }) => {
    if (!CHANGE_FIELDS.has(field)) throw new TypeError('Audit change field is not allowlisted.');
    const change = { field };
    if (VALUE_FIELDS.has(field)) {
      change.previous = safeChangeValue(field, previous);
      change.next = safeChangeValue(field, next);
    }
    return change;
  });
  const safeChangedFields = [...new Set(changedFields)];
  if (safeChangedFields.some((field) => !CHANGE_FIELDS.has(field))) {
    throw new TypeError('Audit changed field is not allowlisted.');
  }

  return {
    eventKey,
    action,
    actorType,
    actorId: actorId ? normalizeId(actorId) : null,
    resourceType,
    resourceId: resourceId === null || resourceId === undefined ? null : resourceId.toString(),
    occurredAt: new Date(occurredAt),
    outcome,
    changes: safeChanges,
    changedFields: safeChangedFields,
    context: {
      source,
      reason,
      cycleNumber: Number.isSafeInteger(cycleNumber) ? cycleNumber : null,
      deadlineAt: deadlineAt ? new Date(deadlineAt) : null,
      detectedAt: detectedAt ? new Date(detectedAt) : null,
      parentResourceType: parentResourceId ? 'ticket' : null,
      parentResourceId: parentResourceId ? parentResourceId.toString() : null
    }
  };
}

module.exports = { AUDIT_ACTIONS, RESOURCE_TYPES, createAuditIntent };
