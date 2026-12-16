const SUPPORT_ROLES = ['administrator', 'support_manager', 'support_agent'];

export function canCreateInternalNote(role, ticketStatus) {
  return SUPPORT_ROLES.includes(role) && ticketStatus !== 'closed';
}

export function notificationTicketPath(notification) {
  if (typeof notification?.ticketId !== 'string' || !notification.ticketId) return null;
  return `/tickets/${encodeURIComponent(notification.ticketId)}`;
}
