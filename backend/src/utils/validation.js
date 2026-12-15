const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_ROLES = ['administrator', 'support_manager', 'support_agent', 'employee'];

function isRequestObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Keep auth validation dependency-free and guard malformed parsed JSON before reading fields.
function validateRegistration(body) {
  if (!isRequestObject(body)) return 'A registration object is required.';
  const { name, email, password } = body;
  if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 100) {
    return 'Name is required and must be 100 characters or fewer.';
  }
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    return 'A valid email address is required.';
  }
  if (typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password, 'utf8') > 72) {
    return 'Password must contain at least 8 characters and no more than 72 UTF-8 bytes.';
  }
  return null;
}

// Login accepts only the credentials needed to authenticate an existing account.
function validateLogin(body) {
  if (!isRequestObject(body)) return 'A login object is required.';
  const { email, password } = body;
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    return 'A valid email address is required.';
  }
  if (typeof password !== 'string' || password.length === 0) {
    return 'Password is required.';
  }
  return null;
}

function validateAdminUserCreation(body) {
  if (!isRequestObject(body)) return 'A user creation object is required.';
  const { name, email, password, role } = body;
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
  if (!isRequestObject(query)) return 'User-list query parameters must be strings.';
  const allowed = ['page', 'limit', 'search', 'role', 'isActive'];
  if (Object.keys(query).some((key) => !allowed.includes(key))) {
    return 'Unsupported user-list query parameter.';
  }
  if (Object.values(query).some((value) => typeof value !== 'string')) {
    return 'User-list query parameters must be strings.';
  }

  const page = query.page === undefined ? 1 : Number(query.page);
  if (query.page !== undefined
    && (!/^\d+$/.test(query.page) || !Number.isSafeInteger(page) || page < 1)) {
    return 'page must be a safe positive integer.';
  }
  const limit = query.limit === undefined ? 25 : Number(query.limit);
  if (query.limit !== undefined
    && (!/^\d+$/.test(query.limit) || !Number.isSafeInteger(limit) || limit < 1 || limit > 100)) {
    return 'limit must be an integer between 1 and 100.';
  }
  if (!Number.isSafeInteger((page - 1) * limit)) {
    return 'The requested pagination offset is too large.';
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
