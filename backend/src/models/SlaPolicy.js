const mongoose = require('mongoose');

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
  }
}, { timestamps: true });

slaPolicySchema.index({ priority: 1 }, { name: 'sla_policy_priority_unique', unique: true });

// Explicitly provision the unique policy key before idempotent defaults are seeded.
slaPolicySchema.statics.ensureSlaPolicyIndexes = function ensureSlaPolicyIndexes() {
  return this.collection.createIndex(
    { priority: 1 },
    { name: 'sla_policy_priority_unique', unique: true }
  );
};

module.exports = mongoose.model('SlaPolicy', slaPolicySchema);
