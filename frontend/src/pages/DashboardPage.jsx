import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import NotificationNavLink from '../components/NotificationNavLink';
import { useAuth } from '../context/AuthContext';

const ROLE_LABELS = {
  administrator: 'Administrator',
  support_manager: 'Support Manager',
  support_agent: 'Support Agent',
  employee: 'Employee'
};

function formatLabel(value) {
  return value.replaceAll('_', ' ');
}

function MetricCards({ items }) {
  return (
    <div className="dashboard-metric-grid">
      {items.map(([label, value, detail]) => (
        <article className="dashboard-metric-card" key={label}>
          <p>{label}</p>
          <strong>{value}</strong>
          {detail && <span>{detail}</span>}
        </article>
      ))}
    </div>
  );
}

function Distribution({ title, values }) {
  const entries = Object.entries(values || {});
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  return (
    <section className="dashboard-panel">
      <h2>{title}</h2>
      {entries.length === 0 || total === 0 ? <p className="muted">No records yet.</p> : (
        <ul className="dashboard-distribution">
          {entries.map(([key, count]) => (
            <li key={key}>
              <span>{formatLabel(key)}</span>
              <span className="dashboard-bar" aria-hidden="true">
                <span style={{ width: `${(count / total) * 100}%` }} />
              </span>
              <strong>{count}</strong>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TicketTable({ title, tickets, emptyMessage }) {
  return (
    <section className="dashboard-panel">
      <h2>{title}</h2>
      {!tickets?.length ? <p className="muted">{emptyMessage}</p> : (
        <div className="ticket-table-wrap">
          <table>
            <thead>
              <tr><th>Ticket</th><th>Title</th><th>Status</th><th>Priority</th><th>Updated</th></tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td><Link to={`/tickets/${ticket.ticketId}`}>{ticket.ticketId}</Link></td>
                  <td>{ticket.title}</td>
                  <td>{formatLabel(ticket.status)}</td>
                  <td>{formatLabel(ticket.priority)}</td>
                  <td>{new Date(ticket.updatedAt).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function SlaPanel({ sla }) {
  if (!sla) return null;
  const rows = [
    ['Response', sla.response],
    ['Resolution cycles', sla.resolution]
  ];
  return (
    <section className="dashboard-panel dashboard-sla-panel">
      <h2>SLA performance</h2>
      <div className="dashboard-sla-grid">
        {rows.map(([label, item]) => (
          <article key={label}>
            <h3>{label}</h3>
            <p>
              Completed on time <strong>{item.completedOnTime}</strong>
              {' · '}Completed late <strong>{item.completedLate}</strong>
            </p>
            <p>
              Outstanding pending <strong>{item.outstandingPending}</strong>
              {' · '}Outstanding overdue <strong>{item.outstandingOverdue}</strong>
            </p>
            <p>
              Approaching <strong>{item.approaching}</strong>
              {' · '}Completed compliance <strong>
                {item.complianceRate === null ? 'Unavailable' : `${(item.complianceRate * 100).toFixed(1)}%`}
              </strong>
            </p>
          </article>
        ))}
        <p className="muted dashboard-sla-note">
          Compliance uses completed obligations only. Pending obligations and tickets without SLA data are not counted as compliant.
        </p>
      </div>
      {sla.tickets && (
        <p className="dashboard-sla-ticket-counts">
          Breached tickets: {sla.tickets.anyBreach} (response {sla.tickets.responseBreach}, resolution {sla.tickets.resolutionBreach})
          {' · '}Escalated tickets: {sla.tickets.escalated}
          {' · '}Escalation events: {sla.tickets.escalationEvents}
          {' · '}Without SLA data: {sla.tickets.withoutSla}
        </p>
      )}
    </section>
  );
}

function ActivityFeed({ items }) {
  return (
    <section className="dashboard-panel">
      <h2>Recent ticket activity</h2>
      {!items?.length ? <p className="muted">No recent ticket activity.</p> : (
        <ul className="dashboard-activity-list">
          {items.map((item, index) => (
            <li key={`${item.ticketId}-${item.eventType}-${item.occurredAt}-${index}`}>
              <span>
                <Link to={`/tickets/${item.ticketId}`}>{item.ticketId}</Link>
                {' · '}{formatLabel(item.eventType)}
                {' · '}{item.actor?.name || (item.actorType === 'system' ? 'System' : 'Former user')}
              </span>
              <time dateTime={item.occurredAt}>{new Date(item.occurredAt).toLocaleString()}</time>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Workload({ agents }) {
  return (
    <section className="dashboard-panel">
      <h2>Assigned workload by agent</h2>
      {!agents?.length ? <p className="muted">No assigned tickets.</p> : (
        <div className="ticket-table-wrap">
          <table>
            <thead>
              <tr><th>Agent</th><th>Account</th><th>Assigned</th><th>Active</th><th>Pending</th><th>Resolved</th></tr>
            </thead>
            <tbody>
              {agents.map((agent) => (
                <tr key={agent.agentId || 'unassigned'}>
                  <td>{agent.name}</td>
                  <td>
                    {!agent.agentId ? 'Unassigned'
                      : agent.isActive === null ? 'Unavailable'
                        : agent.isActive ? 'Active' : 'Inactive'}
                  </td>
                  <td>{agent.assignedTotal}</td>
                  <td>{agent.active}</td>
                  <td>{agent.pending}</td>
                  <td>{agent.resolved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function UserCounts({ usersByRole }) {
  return (
    <section className="dashboard-panel">
      <h2>Users by role and account status</h2>
      <div className="ticket-table-wrap">
        <table>
          <thead><tr><th>Role</th><th>Active</th><th>Inactive</th></tr></thead>
          <tbody>
            {Object.entries(usersByRole || {}).map(([role, counts]) => (
              <tr key={role}>
                <td>{ROLE_LABELS[role] || formatLabel(role)}</td>
                <td>{counts.active}</td>
                <td>{counts.inactive}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function dashboardMetrics(data) {
  if (data.role === 'employee') {
    return [
      ['My tickets', data.tickets.total],
      ['Open', data.tickets.open],
      ['Active', data.tickets.active, 'Includes pending tickets'],
      ['Pending', data.tickets.pending],
      ['Resolved', data.tickets.resolved],
      ['Closed', data.tickets.closed]
    ];
  }
  if (data.role === 'support_agent') {
    return [
      ['Currently assigned', data.assigned.total],
      ['Active assigned', data.assigned.active, 'Includes pending tickets'],
      ['Pending assigned', data.assigned.pending],
      ['Resolved assigned', data.assigned.resolved],
      ['Tickets I created', data.personallyCreated.total]
    ];
  }
  return [
    ['System tickets', data.tickets.total],
    ['Active', data.tickets.active, 'Includes pending tickets'],
    ['Pending', data.tickets.pending],
    ['Unassigned active', data.tickets.unassignedActive],
    ['Tickets with SLA breaches', data.sla.tickets.anyBreach],
    ['Escalated tickets', data.sla.tickets.escalated]
  ];
}

export default function DashboardPage() {
  const { user, token, logout } = useAuth();
  const [dashboard, setDashboard] = useState(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    apiRequest('/dashboard', { token })
      .then((data) => {
        if (active) setDashboard(data);
      })
      .catch((requestError) => {
        if (active) setError(requestError.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    // Ignore results from a prior token or an unmounted dashboard.
    return () => { active = false; };
  }, [token]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <div className="account-menu">
          <Link to="/tickets">{user.role === 'employee' ? 'My tickets' : 'Tickets'}</Link>
          <Link to="/tickets/new">Create ticket</Link>
          <NotificationNavLink />
          {user.role === 'administrator' && <Link to="/admin/users">User management</Link>}
          {user.role === 'administrator' && <Link to="/admin/sla-policies">SLA policies</Link>}
          {user.role === 'administrator' && <Link to="/admin/audit-logs">Audit log</Link>}
          <span>{user.name}</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </div>
      </header>
      <main className="dashboard-content dashboard-page">
        <p className="eyebrow">YOUR WORKSPACE</p>
        <h1>Hello, {user.name}</h1>
        <p className="muted">{ROLE_LABELS[user.role] || 'User'} account</p>
        {isLoading ? <p className="muted" role="status">Loading your dashboard…</p> : error ? (
          <p className="form-error" role="alert">Dashboard could not be loaded: {error}</p>
        ) : dashboard && (
          <>
            <MetricCards items={dashboardMetrics(dashboard)} />
            {dashboard.role === 'employee' && (
              <>
                <div className="dashboard-panels">
                  <Distribution title="Tickets by status" values={dashboard.byStatus} />
                  <Distribution title="Tickets by priority" values={dashboard.byPriority} />
                </div>
                <TicketTable
                  title="Recently created tickets"
                  tickets={dashboard.recentTickets}
                  emptyMessage="You have not created any tickets yet."
                />
              </>
            )}
            {dashboard.role === 'support_agent' && (
              <>
                <div className="dashboard-panels">
                  <Distribution title="Assigned tickets by status" values={dashboard.assigned.byStatus} />
                  <Distribution title="Assigned tickets by priority" values={dashboard.assigned.byPriority} />
                </div>
                <SlaPanel sla={dashboard.assigned.sla} />
                <TicketTable
                  title="Recently assigned tickets"
                  tickets={dashboard.assigned.recentTickets}
                  emptyMessage="No tickets are currently assigned to you."
                />
              </>
            )}
            {['support_manager', 'administrator'].includes(dashboard.role) && (
              <>
                <div className="dashboard-panels">
                  <Distribution title="Tickets by status" values={dashboard.byStatus} />
                  <Distribution title="Tickets by priority" values={dashboard.byPriority} />
                  <Distribution title="Tickets by category" values={dashboard.byCategory} />
                </div>
                <SlaPanel sla={dashboard.sla} />
                <Workload agents={dashboard.workloadByAgent} />
                <TicketTable
                  title="Tickets requiring attention"
                  tickets={dashboard.attentionTickets}
                  emptyMessage="No active tickets currently meet the attention criteria."
                />
                {dashboard.role === 'administrator' && <UserCounts usersByRole={dashboard.usersByRole} />}
              </>
            )}
            <ActivityFeed items={dashboard.recentActivity} />
          </>
        )}
      </main>
    </div>
  );
}
