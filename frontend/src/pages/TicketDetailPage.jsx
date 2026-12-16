
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import TicketForm from '../components/TicketForm';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { resolveStatusSelection } from '../utils/ticketStatus.js';
import { availableStatusChanges } from '../utils/ticketTransitions.js';
import TicketActivityTimeline from '../components/TicketActivityTimeline';
import TicketSlaSummary from '../components/TicketSlaSummary';
import TicketComments from '../components/TicketComments';
import NotificationNavLink from '../components/NotificationNavLink';

function formatLabel(value) {
  return value.replaceAll('_', ' ');
}

const ASSIGNMENT_ROLES = ['administrator', 'support_manager'];
const ASSIGNEE_PAGE_SIZE = 100;

// Load one API-authorized ticket and expose only role-authorized content, assignment, and status actions.
export default function TicketDetailPage() {
  const { ticketId } = useParams();
  const { user, token, logout } = useAuth();
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [nextStatus, setNextStatus] = useState('');
  const [agents, setAgents] = useState([]);
  const [agentsPage, setAgentsPage] = useState(1);
  const [agentsPages, setAgentsPages] = useState(1);
  const [selectedAssignee, setSelectedAssignee] = useState('');
  const [isLoadingAgents, setIsLoadingAgents] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');

  const statusOptions = ticket
    ? availableStatusChanges(user.role, ticket.status, ticket.assignee?.id, user.id)
    : [];

  // Use the same validated selection for dropdown display and API submission.
  const selectedStatus = resolveStatusSelection(nextStatus, statusOptions);

  const canEdit = ticket && (user.role !== 'employee' || ticket.createdBy?.id === user.id);
  const canAssign = ASSIGNMENT_ROLES.includes(user.role);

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

  useEffect(() => {
    if (!canAssign) return undefined;
    let isCurrent = true;
    setIsLoadingAgents(true);
    setAssignmentError('');
    apiRequest(`/tickets/eligible-assignees?page=${agentsPage}&limit=${ASSIGNEE_PAGE_SIZE}`, { token })
      .then((data) => {
        if (!isCurrent) return;
        setAgents(data.agents);
        setAgentsPages(Math.max(data.pagination.pages, 1));
      })
      .catch((loadError) => {
        if (isCurrent) setAssignmentError(loadError.message);
      })
      .finally(() => {
        if (isCurrent) setIsLoadingAgents(false);
      });
    return () => { isCurrent = false; };
  }, [agentsPage, canAssign, token]);

  async function updateContent(content) {
    setError('');
    setNotice('');
    const data = await apiRequest(`/tickets/${encodeURIComponent(ticketId)}`, {
      token,
      method: 'PATCH',
      body: JSON.stringify({ ...content, expectedVersion: ticket.version })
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
      setIsUpdatingStatus(true);
      const data = await apiRequest(`/tickets/${encodeURIComponent(ticketId)}/status`, {
        token,
        method: 'PATCH',
        body: JSON.stringify({ status: selectedStatus, expectedVersion: ticket.version })
      });
      setTicket(data.ticket);
      setNextStatus('');
      setNotice('Ticket status updated.');
    } catch (statusError) {
      setError(statusError.message);
    } finally {
      setIsUpdatingStatus(false);
    }
  }

  async function assignTicket(event) {
    event.preventDefault();
    setAssignmentError('');
    setNotice('');
    if (!agents.some((agent) => agent.id === selectedAssignee)) {
      setAssignmentError('Select an eligible support agent.');
      return;
    }

    try {
      setIsAssigning(true);
      const data = await apiRequest(`/tickets/${encodeURIComponent(ticketId)}/assignee`, {
        token,
        method: 'PATCH',
        body: JSON.stringify({ assigneeId: selectedAssignee, expectedVersion: ticket.version })
      });
      setTicket(data.ticket);
      setSelectedAssignee('');
      setNotice('Ticket assignment updated.');
    } catch (assignmentUpdateError) {
      setAssignmentError(assignmentUpdateError.message);
    } finally {
      setIsAssigning(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <nav className="account-menu" aria-label="Ticket navigation">
          <Link to="/tickets">Tickets</Link>
          <NotificationNavLink />
          {user.role === 'administrator' && <Link to="/admin/users">User management</Link>}
          {user.role === 'administrator' && <Link to="/admin/sla-policies">SLA policies</Link>}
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
                  <div><dt>Assignee</dt><dd>{ticket.assignee?.name || 'Unassigned'}{ticket.assignee?.isActive === false ? ' (inactive)' : ''}</dd></div>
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
                  disabled={!selectedStatus || isUpdatingStatus}
                >
                  {isUpdatingStatus ? 'Updating…' : 'Update status'}
                </button>
              </form>
            )}
            {canAssign && (
              <form className="ticket-assignment-form" onSubmit={assignTicket}>
                <h2>{ticket.assignee ? 'Reassign ticket' : 'Assign ticket'}</h2>
                <label>
                  Eligible support agent
                  <select
                    value={selectedAssignee}
                    onChange={(event) => setSelectedAssignee(event.target.value)}
                    disabled={isLoadingAgents || agents.length === 0 || ticket.status === 'resolved' || ticket.status === 'closed'}
                  >
                    <option value="">Select an agent</option>
                    {agents.map((agent) => (
                      <option key={agent.id} value={agent.id}>
                        {agent.name} ({agent.email})
                      </option>
                    ))}
                  </select>
                </label>
                {agentsPages > 1 && (
                  <div className="assignment-pagination">
                    <button className="button button-secondary" type="button" disabled={agentsPage <= 1 || isLoadingAgents} onClick={() => setAgentsPage((current) => current - 1)}>Previous agents</button>
                    <span>Page {agentsPage} of {agentsPages}</span>
                    <button className="button button-secondary" type="button" disabled={agentsPage >= agentsPages || isLoadingAgents} onClick={() => setAgentsPage((current) => current + 1)}>More agents</button>
                  </div>
                )}
                {isLoadingAgents && <p className="muted">Loading eligible agents…</p>}
                {!isLoadingAgents && agents.length === 0 && !assignmentError && <p className="muted">No eligible support agents available.</p>}
                {assignmentError && <p className="form-error" role="alert">{assignmentError}</p>}
                <button
                  className="button button-primary"
                  type="submit"
                  disabled={!selectedAssignee || isAssigning || isLoadingAgents || ticket.status === 'resolved' || ticket.status === 'closed'}
                >
                  {isAssigning ? 'Saving assignment…' : ticket.assignee ? 'Reassign ticket' : 'Assign ticket'}
                </button>
              </form>
            )}
            <TicketSlaSummary sla={ticket.sla} status={ticket.status} />
            <TicketActivityTimeline activities={ticket.activities} />
            <TicketComments ticket={ticket} />
          </>
        )}
      </main>
    </div>
  );
}
