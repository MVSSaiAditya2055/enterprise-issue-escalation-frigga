const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_ROLES = ['administrator', 'support_manager', 'support_agent', 'employee'];

// Keep request validation explicit and dependency-free for the initial authentication endpoints.
function validateRegistration({ name, email, password } = {}) {
  if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 100) {
    return 'Name is required and must be 100 characters or fewer.';
  }
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    return 'A valid email address is required.';
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return 'Password must be between 8 and 72 characters.';
  }
  return null;
}

// Login accepts only the credentials needed to authenticate an existing account.
function validateLogin({ email, password } = {}) {
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    return 'A valid email address is required.';
  }
  if (typeof password !== 'string' || password.length === 0) {
    return 'Password is required.';
  }
  return null;
}

function validateAdminUserCreation({ name, email, password, role } = {}) {
  const credentialsError = validateRegistration({ name, email, password });
  if (credentialsError) return credentialsError;
  if (!['support_manager', 'support_agent'].includes(role)) {
    return 'Role must be support_manager or support_agent.';
  }
  return null;
}

function validateAdminUserUpdate(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'A user update object is required.';
  }
  const keys = Object.keys(body);
  if (keys.length === 0 || keys.some((key) => !['role', 'isActive'].includes(key))) {
    return 'Provide role and/or isActive only.';
  }
  if (Object.hasOwn(body, 'role') && !USER_ROLES.includes(body.role)) {
    return 'A valid user role is required.';
  }
  if (Object.hasOwn(body, 'isActive') && typeof body.isActive !== 'boolean') {
    return 'isActive must be a boolean.';
  }
  if (body.role === 'administrator' && body.isActive === false) {
    return 'An administrator cannot be promoted and deactivated in the same request.';
  }
  return null;
}

function validateUserListQuery(query = {}) {
  const allowed = ['page', 'limit', 'search', 'role', 'isActive'];
  if (Object.keys(query).some((key) => !allowed.includes(key))) {
    return 'Unsupported user-list query parameter.';
  }
  if (query.page !== undefined && (!/^\d+$/.test(query.page) || Number(query.page) < 1)) {
    return 'page must be a positive integer.';
  }
  if (query.limit !== undefined
    && (!/^\d+$/.test(query.limit) || Number(query.limit) < 1 || Number(query.limit) > 100)) {
    return 'limit must be an integer between 1 and 100.';
  }
  if (query.search !== undefined && (typeof query.search !== 'string' || query.search.length > 100)) {
    return 'search must be 100 characters or fewer.';
  }
  if (query.role !== undefined && !USER_ROLES.includes(query.role)) {
    return 'A valid user role is required.';
  }
  if (query.isActive !== undefined && !['true', 'false'].includes(query.isActive)) {
    return 'isActive must be true or false.';
  }
  return null;
}

module.exports = {
  USER_ROLES,
  validateAdminUserCreation,
  validateAdminUserUpdate,
  validateLogin,
  validateRegistration,
  validateUserListQuery
};
