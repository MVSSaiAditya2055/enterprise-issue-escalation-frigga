const SlaPolicy = require('../models/SlaPolicy');
const AppError = require('../utils/AppError');

const DEFAULT_SLA_POLICIES = Object.freeze([
  { priority: 'low', responseTimeMinutes: 1440, resolutionTimeMinutes: 4320 },
  { priority: 'medium', responseTimeMinutes: 480, resolutionTimeMinutes: 2880 },
  { priority: 'high', responseTimeMinutes: 120, resolutionTimeMinutes: 1440 },
  { priority: 'urgent', responseTimeMinutes: 30, resolutionTimeMinutes: 240 }
]);

function toPublicPolicy(policy) {
  return {
    id: policy.id,
    priority: policy.priority,
    responseTimeMinutes: policy.responseTimeMinutes,
    resolutionTimeMinutes: policy.resolutionTimeMinutes,
    version: Number.isSafeInteger(policy.__v) ? policy.__v : 0,
    createdAt: policy.createdAt,
    updatedAt: policy.updatedAt
  };
}

// Seed only absent priorities; a unique key and $setOnInsert preserve admin edits and make retries safe.
async function initializeDefaultPolicies() {
  await SlaPolicy.ensureSlaPolicyIndexes();
  for (const defaults of DEFAULT_SLA_POLICIES) {
    try {
      await SlaPolicy.updateOne(
        { priority: defaults.priority },
        { $setOnInsert: { ...defaults, __v: 0 } },
        { upsert: true }
      );
    } catch (error) {
      if (error.code !== 11000) throw error;
      const policyExists = await SlaPolicy.exists({ priority: defaults.priority });
      if (!policyExists) throw error;
    }
  }
}

async function listPolicies() {
  const priorityOrder = new Map(DEFAULT_SLA_POLICIES.map((policy, index) => [policy.priority, index]));
  const policies = await SlaPolicy.find();
  policies.sort((left, right) => priorityOrder.get(left.priority) - priorityOrder.get(right.priority));
  return policies.map(toPublicPolicy);
}

async function updatePolicy(priority, changes) {
  const policy = await SlaPolicy.findOneAndUpdate(
    { priority, __v: changes.expectedVersion },
    {
      $set: {
        responseTimeMinutes: changes.responseTimeMinutes,
        resolutionTimeMinutes: changes.resolutionTimeMinutes
      },
      $inc: { __v: 1 }
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (policy) return toPublicPolicy(policy);

  const existing = await SlaPolicy.exists({ priority });
  if (!existing) throw new AppError(404, 'SLA policy not found.');
  throw new AppError(409, 'This SLA policy has changed. Reload it and retry your update.');
}

module.exports = {
  DEFAULT_SLA_POLICIES,
  initializeDefaultPolicies,
  listPolicies,
  toPublicPolicy,
  updatePolicy
};
