const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USER_ROLES = ['administrator', 'support_manager', 'support_agent', 'employee'];
const TICKET_CATEGORIES = ['account_access', 'hardware', 'software', 'network', 'other'];
const TICKET_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const TICKET_STATUSES = ['open', 'assigned', 'in_progress', 'pending', 'resolved', 'closed'];
const SLA_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const MAX_SLA_DURATION_MINUTES = 525600;
const TICKET_ID_PATTERN = /^RN-[0-9A-HJKMNP-TV-Z]{16}$/i;
const USER_ID_PATTERN = /^[a-f\d]{24}$/i;
const AUDIT_RESOURCE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;
const MAX_AUDIT_OFFSET = 10_000;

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

function validateTicketId(ticketId) {
  return typeof ticketId === 'string' && TICKET_ID_PATTERN.test(ticketId)
    ? null
    : 'A valid ticket ID is required.';
}

function validateCommentCreation(body) {
  if (!isRequestObject(body)) return 'A comment object is required.';
  if (Object.keys(body).length !== 2
    || !Object.hasOwn(body, 'content')
    || !Object.hasOwn(body, 'visibility')
    || Object.keys(body).some((key) => !['content', 'visibility'].includes(key))) {
    return 'Provide content and visibility only.';
  }
  if (typeof body.content !== 'string'
    || body.content.trim().length < 1
    || body.content.trim().length > 5000) {
    return 'Comment content must be between 1 and 5000 characters.';
  }
  if (!['public', 'internal'].includes(body.visibility)) {
    return 'Visibility must be public or internal.';
  }
  return null;
}

function validateNotificationId(notificationId) {
  return typeof notificationId === 'string' && USER_ID_PATTERN.test(notificationId)
    ? null
    : 'A valid notification ID is required.';
}

function validateExpectedVersion(value) {
  return Number.isSafeInteger(value) && value >= 0
    ? null
    : 'expectedVersion must be a non-negative safe integer.';
}

function validateTicketContent(body, { allowEmpty = false, allowExpectedVersion = false } = {}) {
  if (!isRequestObject(body)) return 'A ticket object is required.';
  const keys = Object.keys(body);
  const allowed = ['title', 'description', 'category', 'priority'];
  if (allowExpectedVersion) allowed.push('expectedVersion');
  if (keys.some((key) => !allowed.includes(key)) || (!allowEmpty && keys.length === 0)) {
    return 'Provide title, description, category, and/or priority only.';
  }
  if (allowExpectedVersion) {
    const versionError = validateExpectedVersion(body.expectedVersion);
    if (versionError) return versionError;
  }
  if (Object.hasOwn(body, 'title')
    && (typeof body.title !== 'string' || body.title.trim().length < 3 || body.title.trim().length > 160)) {
    return 'Title must be between 3 and 160 characters.';
  }
  if (Object.hasOwn(body, 'description')
    && (typeof body.description !== 'string' || body.description.trim().length < 1 || body.description.trim().length > 10000)) {
    return 'Description must be between 1 and 10000 characters.';
  }
  if (Object.hasOwn(body, 'category') && !TICKET_CATEGORIES.includes(body.category)) {
    return 'A valid ticket category is required.';
  }
  if (Object.hasOwn(body, 'priority') && !TICKET_PRIORITIES.includes(body.priority)) {
    return 'A valid ticket priority is required.';
  }
  return null;
}

function validateTicketCreation(body) {
  const validationError = validateTicketContent(body);
  if (validationError) return validationError;
  for (const field of ['title', 'description', 'category', 'priority']) {
    if (!Object.hasOwn(body, field)) return `Ticket ${field} is required.`;
  }
  return null;
}

function validateTicketUpdate(body) {
  const validationError = validateTicketContent(body, { allowExpectedVersion: true });
  if (validationError) return validationError;
  if (Object.keys(body).length === 1) return 'At least one editable ticket field is required.';
  return null;
}

function validateTicketStatusUpdate(body) {
  if (!isRequestObject(body)) return 'A ticket status object is required.';
  if (Object.keys(body).some((key) => !['status', 'expectedVersion'].includes(key))
    || !Object.hasOwn(body, 'status')) {
    return 'Provide status and expectedVersion only.';
  }
  const versionError = validateExpectedVersion(body.expectedVersion);
  if (versionError) return versionError;
  if (!TICKET_STATUSES.includes(body.status)) return 'A valid ticket status is required.';
  return null;
}

function validateTicketAssignment(body) {
  if (!isRequestObject(body)) return 'A ticket assignment object is required.';
  if (Object.keys(body).length !== 2
    || !Object.hasOwn(body, 'assigneeId')
    || !Object.hasOwn(body, 'expectedVersion')) {
    return 'Provide assigneeId and expectedVersion only.';
  }
  if (typeof body.assigneeId !== 'string' || !USER_ID_PATTERN.test(body.assigneeId)) {
    return 'A valid support agent ID is required.';
  }
  return validateExpectedVersion(body.expectedVersion);
}

function validateSlaPolicyUpdate(body) {
  if (!isRequestObject(body)) return 'An SLA policy object is required.';
  const allowed = ['responseTimeMinutes', 'resolutionTimeMinutes', 'expectedVersion'];
  if (Object.keys(body).length !== allowed.length
    || allowed.some((key) => !Object.hasOwn(body, key))
    || Object.keys(body).some((key) => !allowed.includes(key))) {
    return 'Provide responseTimeMinutes, resolutionTimeMinutes, and expectedVersion only.';
  }
  if (!Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0) {
    return 'expectedVersion must be a non-negative safe integer.';
  }
  for (const field of ['responseTimeMinutes', 'resolutionTimeMinutes']) {
    if (!Number.isSafeInteger(body[field])
      || body[field] < 1
      || body[field] > MAX_SLA_DURATION_MINUTES) {
      return `${field} must be an integer between 1 and ${MAX_SLA_DURATION_MINUTES}.`;
    }
  }
  return null;
}

function validateTicketListQuery(query = {}) {
  if (!isRequestObject(query)) return 'Ticket-list query parameters must be strings.';
  const allowed = [
    'page',
    'limit',
    'search',
    'status',
    'priority',
    'category',
    'assignee',
    'sortBy',
    'sortOrder'
  ];
  if (Object.keys(query).some((key) => !allowed.includes(key))) {
    return 'Unsupported ticket-list query parameter.';
  }
  if (Object.values(query).some((value) => typeof value !== 'string')) {
    return 'Ticket-list query parameters must be strings.';
  }
  const paginationError = validatePaginationQuery(
    Object.fromEntries(Object.entries(query).filter(([key]) => ['page', 'limit'].includes(key))),
    'Ticket-list'
  );
  if (paginationError) return paginationError;
  if (query.search !== undefined && query.search.length > 100) {
    return 'search must be 100 characters or fewer.';
  }
  if (query.status !== undefined && !TICKET_STATUSES.includes(query.status)) {
    return 'A valid ticket status is required.';
  }
  if (query.priority !== undefined && !TICKET_PRIORITIES.includes(query.priority)) {
    return 'A valid ticket priority is required.';
  }
  if (query.category !== undefined && !TICKET_CATEGORIES.includes(query.category)) {
    return 'A valid ticket category is required.';
  }
  if (query.assignee !== undefined
    && query.assignee !== 'unassigned'
    && !USER_ID_PATTERN.test(query.assignee)) {
    return 'assignee must be a valid user ID or unassigned.';
  }
  if (query.sortBy !== undefined && !['createdAt', 'updatedAt', 'priority'].includes(query.sortBy)) {
    return 'sortBy must be createdAt, updatedAt, or priority.';
  }
  if (query.sortOrder !== undefined && !['asc', 'desc'].includes(query.sortOrder)) {
    return 'sortOrder must be asc or desc.';
  }
  return null;
}

function validateEligibleAssigneeListQuery(query = {}) {
  return validatePaginationQuery(query, 'Eligible-agent');
}

function validateCommentListQuery(query = {}) {
  return validatePaginationQuery(query, 'Comment-list');
}

function validateNotificationListQuery(query = {}) {
  return validatePaginationQuery(query, 'Notification-list');
}

function validateAuditLogQuery(query = {}) {
  if (!isRequestObject(query)) return 'Audit-log query parameters must be strings.';
  const allowed = ['page', 'limit', 'action', 'resourceType', 'actorId', 'resourceId', 'from', 'to'];
  if (Object.keys(query).some((key) => !allowed.includes(key))) {
    return 'Unsupported audit-log query parameter.';
  }
  if (Object.values(query).some((value) => typeof value !== 'string')) {
    return 'Audit-log query parameters must be strings.';
  }
  const paginationError = validatePaginationQuery(
    Object.fromEntries(Object.entries(query).filter(([key]) => ['page', 'limit'].includes(key))),
    'Audit-log'
  );
  if (paginationError) return paginationError;
  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 25 : Number(query.limit);
  if ((page - 1) * limit > MAX_AUDIT_OFFSET) {
    return `Audit-log pagination offset must not exceed ${MAX_AUDIT_OFFSET}.`;
  }

  const { AUDIT_ACTIONS, RESOURCE_TYPES } = require('./auditEvents');
  if (query.action !== undefined && !AUDIT_ACTIONS.includes(query.action)) {
    return 'A valid audit action is required.';
  }
  if (query.resourceType !== undefined && !RESOURCE_TYPES.includes(query.resourceType)) {
    return 'A valid audit resource type is required.';
  }
  if (query.actorId !== undefined && !USER_ID_PATTERN.test(query.actorId)) {
    return 'actorId must be a valid user ID.';
  }
  if (query.resourceId !== undefined && !AUDIT_RESOURCE_ID_PATTERN.test(query.resourceId)) {
    return 'resourceId must be a valid resource identifier.';
  }
  for (const field of ['from', 'to']) {
    if (query[field] !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(query[field])) {
      return `${field} must be a UTC date in YYYY-MM-DD format.`;
    }
    if (query[field] !== undefined) {
      const date = new Date(`${query[field]}T00:00:00.000Z`);
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== query[field]) {
        return `${field} must be a valid UTC date.`;
      }
    }
  }
  if (query.from && query.to && query.from > query.to) {
    return 'from must be earlier than or equal to to.';
  }
  return null;
}

function validatePaginationQuery(query, label) {
  if (!isRequestObject(query)) return `${label} query parameters must be strings.`;
  if (Object.keys(query).some((key) => !['page', 'limit'].includes(key))) {
    return `Unsupported ${label.toLowerCase()} query parameter.`;
  }
  if (Object.values(query).some((value) => typeof value !== 'string')) {
    return `${label} query parameters must be strings.`;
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
  return null;
}

module.exports = {
  TICKET_CATEGORIES,
  TICKET_ID_PATTERN,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  SLA_PRIORITIES,
  USER_ROLES,
  validateAdminUserCreation,
  validateAdminUserUpdate,
  validateAuditLogQuery,
  validateCommentCreation,
  validateCommentListQuery,
  validateEligibleAssigneeListQuery,
  validateLogin,
  validateNotificationId,
  validateNotificationListQuery,
  validateRegistration,
  validateTicketAssignment,
  validateTicketCreation,
  validateTicketId,
  validateTicketListQuery,
  validateTicketStatusUpdate,
  validateTicketUpdate,
  validateSlaPolicyUpdate,
  validateUserListQuery
};
