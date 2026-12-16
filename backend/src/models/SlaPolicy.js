const mongoose = require('mongoose');
const auditIntentSchema = require('./auditIntentSchema');

const SLA_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const slaPolicySchema = new mongoose.Schema({
  priority: {
    type: String,
    enum: SLA_PRIORITIES,
    required: true,
    immutable: true
  },
  responseTimeMinutes: {
    type: Number,
    required: true,
    min: 1,
    max: 525600,
    validate: Number.isSafeInteger
  },
  resolutionTimeMinutes: {
    type: Number,
    required: true,
    min: 1,
    max: 525600,
    validate: Number.isSafeInteger
  },
  auditIntents: {
    type: [auditIntentSchema],
    default: [],
    select: false
  }
}, { timestamps: true });

slaPolicySchema.index({ priority: 1 }, { name: 'sla_policy_priority_unique', unique: true });
slaPolicySchema.index(
  { 'auditIntents.eventKey': 1 },
  {
    name: 'sla_policy_pending_audits',
    partialFilterExpression: { 'auditIntents.eventKey': { $type: 'string' } }
  }
);

// Explicitly provision the unique policy key before idempotent defaults are seeded.
slaPolicySchema.statics.ensureSlaPolicyIndexes = function ensureSlaPolicyIndexes() {
  return Promise.all([
    this.collection.createIndex(
    { priority: 1 },
    { name: 'sla_policy_priority_unique', unique: true }
    ),
    this.collection.createIndex(
      { 'auditIntents.eventKey': 1 },
      {
        name: 'sla_policy_pending_audits',
        partialFilterExpression: { 'auditIntents.eventKey': { $type: 'string' } }
      }
    )
  ]);
};

module.exports = mongoose.model('SlaPolicy', slaPolicySchema);
