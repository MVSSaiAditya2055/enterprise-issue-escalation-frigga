const NOTIFICATION_TYPES = Object.freeze([
  'ticket_assigned',
  'ticket_reassigned',
  'ticket_status_changed',
  'public_comment',
  'internal_note',
  'sla_escalated'
]);

const SUPPORT_ROLES = Object.freeze(['administrator', 'support_manager', 'support_agent']);

module.exports = { NOTIFICATION_TYPES, SUPPORT_ROLES };
