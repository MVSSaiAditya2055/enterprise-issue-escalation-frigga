import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatSlaState, getSlaIndicators } from '../utils/sla.js';
import { buildTicketQuery } from '../utils/ticketQuery.js';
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

export default function TicketListPage() {
  const { user, token, logout } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    category: '',
    assignee: ''
  });
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [filterOptions, setFilterOptions] = useState(null);
  const [filterOptionsError, setFilterOptionsError] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(searchText), 300);
    return () => clearTimeout(timer);
  }, [searchText]);

  useEffect(() => {
    let active = true;
    apiRequest('/tickets/filter-options', { token })
      .then((options) => {
        if (active) {
          setFilterOptions(options);
          setFilterOptionsError('');
        }
      })
      .catch((requestError) => {
        if (active) setFilterOptionsError(requestError.message);
      });
    return () => { active = false; };
  }, [token]);

  const requestPath = buildTicketQuery({
    page,
    limit: PAGE_SIZE,
    search,
    ...filters,
    sortBy,
    sortOrder
  });

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    apiRequest(requestPath, { token })
      .then((data) => {
        if (!active) return;
        setTickets(data.tickets);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (active) {
          setTickets([]);
          setPagination({ page, pages: 0, total: 0 });
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    // A changed query invalidates this closure so slower prior responses cannot replace current results.
    return () => { active = false; };
  }, [requestPath, token]);

  function updateFilter(field, value) {
    setFilters((current) => ({ ...current, [field]: value }));
    setPage(1);
  }

  function clearFilters() {
    setSearchText('');
    setSearch('');
    setFilters({ status: '', priority: '', category: '', assignee: '' });
    setSortBy('createdAt');
    setSortOrder('desc');
    setPage(1);
  }

  const canFilterAssignee = ['administrator', 'support_manager'].includes(user.role);

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <nav className="account-menu" aria-label="Ticket navigation">
          <Link to="/dashboard">Workspace</Link>
          <NotificationNavLink />
          {user.role === 'administrator' && <Link to="/admin/users">User management</Link>}
          {user.role === 'administrator' && <Link to="/admin/sla-policies">SLA policies</Link>}
          {user.role === 'administrator' && <Link to="/admin/audit-logs">Audit log</Link>}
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
        <section className="ticket-filters" aria-label="Search and filter tickets">
          <label>
            Search tickets
            <input
              type="search"
              maxLength={100}
              value={searchText}
              onChange={(event) => {
                setSearchText(event.target.value);
                setPage(1);
              }}
              placeholder="Ticket ID, title or description"
            />
          </label>
          <label>
            Status
            <select value={filters.status} onChange={(event) => updateFilter('status', event.target.value)}>
              <option value="">All statuses</option>
              {(filterOptions?.statuses || []).map((status) => (
                <option key={status} value={status}>{formatLabel(status)}</option>
              ))}
            </select>
          </label>
          <label>
            Priority
            <select value={filters.priority} onChange={(event) => updateFilter('priority', event.target.value)}>
              <option value="">All priorities</option>
              {(filterOptions?.priorities || []).map((priority) => (
                <option key={priority} value={priority}>{formatLabel(priority)}</option>
              ))}
            </select>
          </label>
          <label>
            Category
            <select value={filters.category} onChange={(event) => updateFilter('category', event.target.value)}>
              <option value="">All categories</option>
              {(filterOptions?.categories || []).map((category) => (
                <option key={category} value={category}>{formatLabel(category)}</option>
              ))}
            </select>
          </label>
          {canFilterAssignee && (
            <label>
              Assignee
              <select
                value={filters.assignee}
                onChange={(event) => updateFilter('assignee', event.target.value)}
              >
                <option value="">All assignees</option>
                {(filterOptions?.assignees || []).map((assignee) => (
                  <option key={assignee.id} value={assignee.id}>
                    {assignee.name}{assignee.isActive ? '' : ' (inactive)'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            Sort by
            <select value={sortBy} onChange={(event) => {
              setSortBy(event.target.value);
              setPage(1);
            }}>
              <option value="createdAt">Created date</option>
              <option value="updatedAt">Updated date</option>
              <option value="priority">Priority</option>
            </select>
          </label>
          <label>
            Direction
            <select value={sortOrder} onChange={(event) => {
              setSortOrder(event.target.value);
              setPage(1);
            }}>
              <option value="desc">Descending</option>
              <option value="asc">Ascending</option>
            </select>
          </label>
          <button className="button button-secondary" onClick={clearFilters}>Clear filters</button>
          {filterOptionsError && (
            <p className="form-error filter-options-error" role="alert">
              Filter options could not be loaded: {filterOptionsError}
            </p>
          )}
        </section>
        {error && <p className="form-error" role="alert">{error}</p>}
        {isLoading ? <p className="muted">Loading tickets…</p> : (
          <section className="ticket-list-panel" aria-label="Ticket list">
            {tickets.length === 0 ? <p className="muted">No tickets match these filters.</p> : (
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
