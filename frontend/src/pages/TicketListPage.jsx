import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatSlaState, getSlaIndicators } from '../utils/sla.js';
import NotificationNavLink from '../components/NotificationNavLink';

const PAGE_SIZE = 25;

function formatLabel(value) {
  return value.replaceAll('_', ' ');
}

function formatSlaSummary(ticket) {
  const sla = getSlaIndicators(ticket.sla, ticket.status);
  if (!sla.available) return 'Unavailable';
  return `${formatSlaState(sla.response)} response / ${formatSlaState(sla.resolution)} resolution${sla.escalated ? ' · Escalated' : ''}`;
}

// Load only the server-authorized ticket page; the backend scopes employee results to their owner ID.
export default function TicketListPage() {
  const { user, token, logout } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const loadTickets = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await apiRequest(`/tickets?page=${page}&limit=${PAGE_SIZE}`, { token });
      setTickets(data.tickets);
      setPagination(data.pagination);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [page, token]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <nav className="account-menu" aria-label="Ticket navigation">
          <Link to="/dashboard">Workspace</Link>
          <NotificationNavLink />
          {user.role === 'administrator' && <Link to="/admin/users">User management</Link>}
          {user.role === 'administrator' && <Link to="/admin/sla-policies">SLA policies</Link>}
          <span>{user.name}</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </nav>
      </header>
      <main className="dashboard-content ticket-content">
        <div className="ticket-page-heading">
          <div>
            <p className="eyebrow">SERVICE DESK</p>
            <h1>
              {user.role === 'employee'
                ? 'My tickets'
                : user.role === 'support_agent'
                  ? 'My queue and created tickets'
                  : 'Tickets'}
            </h1>
            <p className="muted">{pagination.total} ticket(s)</p>
          </div>
          <Link className="button button-primary" to="/tickets/new">Create ticket</Link>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {isLoading ? <p className="muted">Loading tickets…</p> : (
          <section className="ticket-list-panel" aria-label="Ticket list">
            {tickets.length === 0 ? <p className="muted">No tickets yet.</p> : (
              <div className="ticket-table-wrap">
                <table>
                  <thead>
                    <tr><th>Ticket</th><th>Title</th><th>Category</th><th>Priority</th><th>Status</th><th>Assignee</th><th>SLA</th><th>Created</th></tr>
                  </thead>
                  <tbody>
                    {tickets.map((ticket) => (
                      <tr key={ticket.id}>
                        <td><Link to={`/tickets/${ticket.ticketId}`}>{ticket.ticketId}</Link></td>
                        <td>{ticket.title}</td>
                        <td>{formatLabel(ticket.category)}</td>
                        <td>{formatLabel(ticket.priority)}</td>
                        <td>{formatLabel(ticket.status)}</td>
                        <td>{ticket.assignee?.name || 'Unassigned'}</td>
                        <td>{formatSlaSummary(ticket)}</td>
                        <td>{new Date(ticket.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        <div className="pagination">
          <button className="button button-secondary" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span>Page {pagination.page} of {Math.max(pagination.pages, 1)}</span>
          <button className="button button-secondary" disabled={page >= pagination.pages || isLoading} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      </main>
    </div>
  );
}
