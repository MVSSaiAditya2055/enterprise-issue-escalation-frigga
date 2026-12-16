import { getSlaIndicators, formatSlaState } from '../utils/sla.js';

function formatTime(value) {
  return value ? new Date(value).toLocaleString() : '—';
}

function SlaRow({ label, deadlineAt, completedAt, breach, state }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <span className={`sla-state sla-state-${state}`}>{formatSlaState(state)}</span>
        <span> · Deadline: {formatTime(deadlineAt)}</span>
        {completedAt && <span> · Completed: {formatTime(completedAt)}</span>}
        {breach && <span> · Breach recorded: {formatTime(breach.detectedAt)}</span>}
      </dd>
    </div>
  );
}

// Show the policy snapshot and keep breach detection time distinct from the original deadline.
export default function TicketSlaSummary({ sla, status }) {
  const indicators = getSlaIndicators(sla, status);
  if (!indicators.available) {
    return (
      <section className="ticket-sla-panel" aria-label="Service level agreement">
        <h2>SLA tracking</h2>
        <p className="muted">SLA tracking is unavailable for this legacy ticket.</p>
      </section>
    );
  }

  const activeCycle = sla.resolutionCycles?.at(-1);
  return (
    <section className="ticket-sla-panel" aria-label="Service level agreement">
      <div className="sla-panel-heading">
        <h2>SLA tracking</h2>
        {indicators.escalated && <span className="sla-escalation-badge" role="status">Escalated</span>}
      </div>
      <p className="muted">
        Deadlines use the {sla.policySnapshot.priority} priority policy snapshot
        ({sla.policySnapshot.responseTimeMinutes} min response / {sla.policySnapshot.resolutionTimeMinutes} min resolution).
        Later priority edits do not change these deadlines.
      </p>
      <dl className="ticket-properties">
        <SlaRow
          label="First response"
          deadlineAt={sla.responseDeadlineAt}
          completedAt={sla.firstResponseAt}
          breach={sla.responseBreach}
          state={indicators.response}
        />
        <SlaRow
          label="Current resolution cycle"
          deadlineAt={activeCycle?.deadlineAt}
          completedAt={activeCycle?.resolvedAt}
          breach={activeCycle?.breach}
          state={indicators.resolution}
        />
      </dl>
      {sla.escalations?.length > 0 && (
        <p className="sla-escalation-note">
          Escalated {sla.escalations.length} time(s). Latest escalation: {formatTime(sla.escalations.at(-1).escalatedAt)}
        </p>
      )}
    </section>
  );
}
