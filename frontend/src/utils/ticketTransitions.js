const SUPPORT_ROLES = ['support_agent', 'support_manager', 'administrator'];

// Keep the visible transitions aligned with the backend role and ownership policy.
export function availableStatusChanges(role, status, assigneeId, userId) {
  if (!SUPPORT_ROLES.includes(role)) return [];
  if (role === 'support_agent' && assigneeId !== userId) return [];

  if (status === 'assigned') return ['in_progress'];
  if (status === 'in_progress') return ['pending', 'resolved'];
  if (status === 'pending') return ['in_progress', 'resolved'];
  if (status === 'resolved' && role !== 'support_agent') return ['in_progress', 'closed'];
  return [];
}
