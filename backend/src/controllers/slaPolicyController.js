const AppError = require('../utils/AppError');
const { SLA_PRIORITIES, validateSlaPolicyUpdate } = require('../utils/validation');
const slaPolicyService = require('../services/slaPolicyService');

async function listPolicies(req, res) {
  return res.status(200).json({
    success: true,
    data: { policies: await slaPolicyService.listPolicies() },
    error: null
  });
}

async function updatePolicy(req, res) {
  if (!SLA_PRIORITIES.includes(req.params.priority)) {
    throw new AppError(400, 'A valid ticket priority is required.');
  }
  const validationError = validateSlaPolicyUpdate(req.body);
  if (validationError) throw new AppError(400, validationError);
  return res.status(200).json({
    success: true,
    data: { policy: await slaPolicyService.updatePolicy(req.params.priority, req.body, req.user) },
    error: null
  });
}

module.exports = { listPolicies, updatePolicy };
