const EVENT_LABELS = {
  ticket_created: 'Ticket created',
  content_updated: 'Ticket details updated',
  assigned: 'Ticket assigned',
  reassigned: 'Ticket reassigned',
  status_changed: 'Status changed',
  reopened: 'Ticket reopened',
  closed: 'Ticket closed',
  response_sla_breached: 'Response SLA breached',
  resolution_sla_breached: 'Resolution SLA breached',
  ticket_escalated: 'Ticket escalated'
};

function displayValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return value.name || value.id || 'Updated';
  return String(value).replaceAll('_', ' ');
}

function formatField(field) {
  return field.replaceAll(/([A-Z])/g, ' $1').replaceAll('_', ' ');
}

// Activity is server-authored; this component renders the historical snapshot without implying missing legacy events.
export default function TicketActivityTimeline({ activities = [] }) {
  const chronologicalActivities = [...activities].sort(
    (left, right) => new Date(left.occurredAt) - new Date(right.occurredAt)
  );

  return (
    <section className="ticket-activity-panel" aria-labelledby="ticket-activity-heading">
      <h2 id="ticket-activity-heading">Activity</h2>
      {chronologicalActivities.length === 0 ? (
        <p className="muted">No activity recorded. Tickets created before activity tracking may have no recorded history.</p>
      ) : (
        <ol className="ticket-activity-list">
          {chronologicalActivities.map((activity) => (
            <li key={activity.id}>
              <div className="ticket-activity-heading">
                <strong>{EVENT_LABELS[activity.eventType] || 'Ticket updated'}</strong>
                <time dateTime={activity.occurredAt}>{new Date(activity.occurredAt).toLocaleString()}</time>
              </div>
              <p className="muted">By {activity.actorType === 'system' ? 'System' : activity.actor?.name || 'Unknown user'}</p>
              {activity.changes?.length > 0 && (
                <ul>
                  {activity.changes.map((change, index) => (
                    <li key={`${change.field}-${index}`}>
                      {formatField(change.field)}: {displayValue(change.previous)} → {displayValue(change.next)}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
