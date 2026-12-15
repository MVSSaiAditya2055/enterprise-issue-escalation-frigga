
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import TicketForm from '../components/TicketForm';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { resolveStatusSelection } from '../utils/ticketStatus.js';

const STAFF_ROLES = ['support_agent', 'support_manager', 'administrator'];

function availableStatusChanges(role, status) {
  if (!STAFF_ROLES.includes(role)) return [];
  if (status === 'open') return ['in_progress'];
  if (status === 'in_progress') return ['resolved'];
  if (status === 'resolved' && role !== 'support_agent') return ['in_progress', 'closed'];
  return [];
}

function formatLabel(value) {
  return value.replaceAll('_', ' ');
}

// Load one API-authorized ticket and expose only owner/staff content edits and support status actions.
export default function TicketDetailPage() {
  const { ticketId } = useParams();
  const { user, token, logout } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [nextStatus, setNextStatus] = useState('');

  const statusOptions = ticket ? availableStatusChanges(user.role, ticket.status) : [];

  // Use the same validated selection for dropdown display and API submission.
  const selectedStatus = resolveStatusSelection(nextStatus, statusOptions);

  const canEdit = ticket && (user.role !== 'employee' || ticket.createdBy?.id === user.id);

  const loadTicket = useCallback(async () => {
    setIsLoading(true);
    setError('');
    setNextStatus('');
    try {
      const data = await apiRequest(`/tickets/${encodeURIComponent(ticketId)}`, { token });
      setTicket(data.ticket);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [ticketId, token]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);

  async function updateContent(content) {
    setError('');
    setNotice('');
    const data = await apiRequest(`/tickets/${encodeURIComponent(ticketId)}`, {
      token,
      method: 'PATCH',
      body: JSON.stringify(content)
    });
    setTicket(data.ticket);
    setIsEditing(false);
    setNotice('Ticket details updated.');
  }

  async function updateStatus(event) {
    event.preventDefault();
    setError('');
    setNotice('');

    // Prevent requests containing an empty or unavailable status.
    if (!selectedStatus) {
      setError('Please select a valid status.');
      return;
    }

    try {
      const data = await apiRequest(`/tickets/${encodeURIComponent(ticketId)}/status`, {
        token,
        method: 'PATCH',
        body: JSON.stringify({ status: selectedStatus })
      });
      setTicket(data.ticket);
      setNextStatus('');
      setNotice('Ticket status updated.');
    } catch (statusError) {
      setError(statusError.message);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <nav className="account-menu" aria-label="Ticket navigation">
          <Link to="/tickets">Tickets</Link>
          {user.role === 'administrator' && <Link to="/admin/users">User management</Link>}
          <span>{user.name}</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </nav>
      </header>
      <main className="dashboard-content ticket-content">
        <p className="eyebrow">SERVICE DESK</p>
        <p><Link to="/tickets">← Back to tickets</Link></p>
        {isLoading && <p className="muted">Loading ticket…</p>}
        {!isLoading && error && <p className="form-error" role="alert">{error}</p>}
        {!isLoading && ticket && (
          <>
            <div className="ticket-page-heading">
              <div>
                <h1>{ticket.title}</h1>
                <p className="muted">{ticket.ticketId} · {formatLabel(ticket.status)}</p>
              </div>
              {canEdit && !isEditing && (
                <button className="button button-secondary" onClick={() => setIsEditing(true)}>Edit details</button>
              )}
            </div>
            {notice && <p className="status-message" role="status">{notice}</p>}
            <section className="ticket-detail-panel">
              {isEditing ? (
                <TicketForm
                  key={ticket.id}
                  initialTicket={ticket}
                  onSubmit={updateContent}
                  submitLabel="Save changes"
                />
              ) : (
                <dl className="ticket-properties">
                  <div><dt>Description</dt><dd>{ticket.description}</dd></div>
                  <div><dt>Category</dt><dd>{formatLabel(ticket.category)}</dd></div>
                  <div><dt>Priority</dt><dd>{formatLabel(ticket.priority)}</dd></div>
                  <div><dt>Created by</dt><dd>{ticket.createdBy?.name || 'Unknown user'}</dd></div>
                  <div><dt>Assignee</dt><dd>{ticket.assignee?.name || 'Unassigned'}</dd></div>
                  <div><dt>Created</dt><dd>{new Date(ticket.createdAt).toLocaleString()}</dd></div>
                  <div><dt>Last updated</dt><dd>{new Date(ticket.updatedAt).toLocaleString()}</dd></div>
                </dl>
              )}
            </section>
            {statusOptions.length > 0 && (
              <form className="ticket-status-form" onSubmit={updateStatus}>
                <label>
                  Change status
                  <select
                    value={selectedStatus}
                    onChange={(event) => setNextStatus(event.target.value)}
                  >
                    <option value="" disabled>Select a status</option>
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>
                        {formatLabel(status)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="button button-primary"
                  type="submit"
                  disabled={!selectedStatus}
                >
                  Update status
                </button>
              </form>
            )}
          </>
        )}
      </main>
    </div>
  );
}
