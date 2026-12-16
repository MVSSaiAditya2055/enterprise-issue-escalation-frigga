function visibilityFilter(user) {
  if (user.role === 'employee') return { createdBy: user._id };
  if (user.role === 'support_agent') {
    return { $or: [{ assignee: user._id }, { createdBy: user._id }] };
  }
  return {};
}

function accessFilter(user, access = 'view') {
  if (access === 'status' && user.role === 'support_agent') {
    return { assignee: user._id };
  }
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
  canAccessTicket,
  isCurrentAssignee,
  ticketFilter,
  visibilityFilter
};
