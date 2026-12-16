const AppError = require('../utils/AppError');
const {
  validateAdminUserCreation,
  validateAdminUserUpdate,
  validateUserListQuery
} = require('../utils/validation');
const adminUserService = require('../services/adminUserService');

// Validate filters before querying and wrap paginated results in the common API envelope.
async function listUsers(req, res) {
  const validationError = validateUserListQuery(req.query);
  if (validationError) throw new AppError(400, validationError);

  return res.status(200).json({
    success: true,
    data: await adminUserService.listUsers(req.query),
    error: null
  });
}

// Reject malformed IDs before they reach Mongoose's casting layer.
async function getUser(req, res) {
  if (!/^[a-f\d]{24}$/i.test(req.params.userId)) throw new AppError(400, 'A valid user ID is required.');

  return res.status(200).json({
    success: true,
    data: { user: await adminUserService.getUser(req.params.userId) },
    error: null
  });
}

// Create the support account and return only the service's safe public user shape.
async function createUser(req, res) {
  const validationError = validateAdminUserCreation(req.body);
  if (validationError) throw new AppError(400, validationError);

  return res.status(201).json({
    success: true,
    data: { user: await adminUserService.createSupportUser(req.body, req.user) },
    error: null
  });
}

// Enforce a narrow update contract before applying role and account-status changes.
async function updateUser(req, res) {
  const validationError = validateAdminUserUpdate(req.body);
  if (validationError) throw new AppError(400, validationError);
  if (!/^[a-f\d]{24}$/i.test(req.params.userId)) throw new AppError(400, 'A valid user ID is required.');

  return res.status(200).json({
    success: true,
    data: { user: await adminUserService.updateUser(req.params.userId, req.body, req.user) },
    error: null
  });
}

module.exports = { createUser, getUser, listUsers, updateUser };
