const mongoose = require('mongoose');
const AppError = require('./AppError');

const TICKET_VISIBILITY_ROLES = new Set([
  'employee',
  'support_agent',
  'support_manager',
  'administrator'
]);

function userObjectId(user) {
  const id = user?._id || user?.id;
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (typeof id !== 'string' || !mongoose.isValidObjectId(id)) {
    throw new TypeError('An authenticated user with a valid MongoDB ObjectId is required.');
  }
  return new mongoose.Types.ObjectId(id);
}

// Keep ordinary-query and aggregation scopes identical while materializing a BSON ObjectId explicitly.
function visibilityFilter(user) {
  if (!user || !TICKET_VISIBILITY_ROLES.has(user.role)) {
    throw new AppError(403, 'The authenticated role cannot access tickets.');
  }
  const userId = userObjectId(user);
  if (user.role === 'employee') return { createdBy: userId };
  if (user.role === 'support_agent') {
    return { $or: [{ assignee: userId }, { createdBy: userId }] };
  }
  if (user.role === 'support_manager' || user.role === 'administrator') return {};
  throw new AppError(403, 'The authenticated role cannot access tickets.');
}

function accessFilter(user, access = 'view') {
  if (access === 'status' && user.role === 'support_agent') {
    return { assignee: userObjectId(user) };
  }
  return visibilityFilter(user);
}

// Aggregation predicates are not Mongoose-cast, so use ObjectIds explicitly in every scope.
function aggregationVisibilityFilter(user) {
  return visibilityFilter(user);
}

function ticketFilter(ticketId, user, access = 'view') {
  return { ticketId: ticketId.toUpperCase(), ...accessFilter(user, access) };
}

function canAccessTicket(ticket, user) {
  if (!ticket || !user) return false;
  if (user.role === 'administrator' || user.role === 'support_manager') return true;
  const creatorId = ticket.createdBy?._id || ticket.createdBy;
  const assigneeId = ticket.assignee?._id || ticket.assignee;
  const userId = user._id || user.id;
  if (user.role === 'employee') {
    return creatorId?.toString() === userId?.toString();
  }
  if (user.role === 'support_agent') {
    return creatorId?.toString() === userId?.toString()
      || assigneeId?.toString() === userId?.toString();
  }
  return false;
}

function isCurrentAssignee(ticket, user) {
  const assigneeId = ticket.assignee?._id || ticket.assignee;
  return assigneeId && assigneeId.toString() === user._id.toString();
}

module.exports = {
  accessFilter,
  aggregationVisibilityFilter,
  canAccessTicket,
  isCurrentAssignee,
  ticketFilter,
  userObjectId,
  visibilityFilter
};
