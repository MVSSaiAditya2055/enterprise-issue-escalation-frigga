const mongoose = require('mongoose');
const auditIntentSchema = require('./auditIntentSchema');
const { AUDIT_ACTIONS, RESOURCE_TYPES } = require('../utils/auditEvents');

const auditLogSchema = new mongoose.Schema({
  eventKey: { type: String, required: true, immutable: true },
  action: { type: String, enum: AUDIT_ACTIONS, required: true, immutable: true },
  actorType: {
    type: String,
    enum: ['authenticated_user', 'unauthenticated_actor', 'system'],
    required: true,
    immutable: true
  },
  actorId: { type: String, default: null, immutable: true },
  resourceType: { type: String, enum: RESOURCE_TYPES, required: true, immutable: true },
  resourceId: { type: String, default: null, immutable: true },
  occurredAt: { type: Date, required: true, immutable: true },
  outcome: { type: String, enum: ['success', 'failure'], required: true, immutable: true },
  changes: { type: [auditIntentSchema.path('changes').schema], default: [], immutable: true },
  changedFields: { type: [String], default: [], immutable: true },
  context: {
    source: { type: String, enum: ['api', 'bootstrap', 'sla_monitor'], required: true, immutable: true },
    reason: { type: String, default: null, immutable: true },
    cycleNumber: { type: Number, default: null, immutable: true },
    deadlineAt: { type: Date, default: null, immutable: true },
    detectedAt: { type: Date, default: null, immutable: true },
    parentResourceType: { type: String, enum: ['ticket', null], default: null, immutable: true },
    parentResourceId: { type: String, default: null, immutable: true }
  }
}, { versionKey: false, strict: 'throw' });

auditLogSchema.index({ eventKey: 1 }, { name: 'audit_event_key_unique', unique: true });
auditLogSchema.index({ occurredAt: -1, _id: -1 }, { name: 'audit_chronological' });
auditLogSchema.index({ action: 1, occurredAt: -1, _id: -1 }, { name: 'audit_action_chronological' });
auditLogSchema.index({ resourceType: 1, occurredAt: -1, _id: -1 }, { name: 'audit_resource_type_chronological' });
auditLogSchema.index({ actorId: 1, occurredAt: -1, _id: -1 }, { name: 'audit_actor_chronological' });
auditLogSchema.index({ resourceId: 1, occurredAt: -1, _id: -1 }, { name: 'audit_resource_chronological' });

auditLogSchema.statics.ensureAuditIndexes = async function ensureAuditIndexes() {
  await this.collection.createIndex(
    { eventKey: 1 },
    { name: 'audit_event_key_unique', unique: true }
  );
  await this.collection.createIndex(
    { occurredAt: -1, _id: -1 },
    { name: 'audit_chronological' }
  );
  await this.collection.createIndex(
    { action: 1, occurredAt: -1, _id: -1 },
    { name: 'audit_action_chronological' }
  );
  await this.collection.createIndex(
    { resourceType: 1, occurredAt: -1, _id: -1 },
    { name: 'audit_resource_type_chronological' }
  );
  await this.collection.createIndex(
    { actorId: 1, occurredAt: -1, _id: -1 },
    { name: 'audit_actor_chronological' }
  );
  await this.collection.createIndex(
    { resourceId: 1, occurredAt: -1, _id: -1 },
    { name: 'audit_resource_chronological' }
  );
};

module.exports = mongoose.model('AuditLog', auditLogSchema);
