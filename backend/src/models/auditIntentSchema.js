const mongoose = require('mongoose');
const { AUDIT_ACTIONS, RESOURCE_TYPES } = require('../utils/auditEvents');

const auditChangeSchema = new mongoose.Schema({
  field: { type: String, required: true },
  previous: { type: mongoose.Schema.Types.Mixed },
  next: { type: mongoose.Schema.Types.Mixed }
}, { _id: false, strict: 'throw' });

module.exports = new mongoose.Schema({
  eventKey: { type: String, required: true },
  action: { type: String, enum: AUDIT_ACTIONS, required: true },
  actorType: {
    type: String,
    enum: ['authenticated_user', 'unauthenticated_actor', 'system'],
    required: true
  },
  actorId: { type: String, default: null },
  resourceType: { type: String, enum: RESOURCE_TYPES, required: true },
  resourceId: { type: String, default: null },
  occurredAt: { type: Date, required: true },
  outcome: { type: String, enum: ['success', 'failure'], required: true },
  changes: { type: [auditChangeSchema], default: [] },
  changedFields: { type: [String], default: [] },
  context: {
    source: { type: String, enum: ['api', 'bootstrap', 'sla_monitor'], required: true },
    reason: { type: String, default: null },
    cycleNumber: { type: Number, default: null },
    deadlineAt: { type: Date, default: null },
    detectedAt: { type: Date, default: null },
    parentResourceType: { type: String, enum: ['ticket', null], default: null },
    parentResourceId: { type: String, default: null }
  }
}, { _id: false, strict: 'throw' });
