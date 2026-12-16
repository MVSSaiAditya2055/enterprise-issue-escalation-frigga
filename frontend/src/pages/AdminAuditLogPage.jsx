import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import NotificationNavLink from '../components/NotificationNavLink';
import { useAuth } from '../context/AuthContext';
import { buildAuditLogQuery, formatAuditLabel } from '../utils/auditLog.js';

const ACTIONS = [
  'auth.login.succeeded', 'auth.login.failed', 'user.registered',
  'admin.user.created', 'admin.user.role_changed', 'admin.user.activated',
  'admin.user.deactivated', 'admin.bootstrap_provisioned', 'ticket.created',
  'ticket.content_updated', 'ticket.assigned', 'ticket.reassigned',
  'ticket.status_changed', 'ticket.reopened', 'ticket.closed',
  'sla.policy_updated', 'sla.response_breached', 'sla.resolution_breached',
  'sla.escalated', 'comment.public_created', 'comment.internal_note_created'
];
const RESOURCE_TYPES = ['authentication', 'user', 'ticket', 'sla_policy', 'comment'];

function ChangeDetails({ record }) {
  return (
    <details className="audit-record-details">
      <summary>View safe details</summary>
      <dl>
        <dt>Record ID</dt><dd>{record.id}</dd>
        <dt>Actor type</dt><dd>{formatAuditLabel(record.actorType)}</dd>
        <dt>Actor ID</dt><dd>{record.actorId || 'Unavailable'}</dd>
        <dt>Resource</dt><dd>{record.resourceType} · {record.resourceId || 'Unavailable'}</dd>
        {record.changedFields.length > 0 && (
          <><dt>Changed fields</dt><dd>{record.changedFields.map(formatAuditLabel).join(', ')}</dd></>
        )}
        {record.changes.map((change, index) => (
          <div className="audit-change" key={`${change.field}-${index}`}>
            <dt>{formatAuditLabel(change.field)}</dt>
            <dd>
              {Object.hasOwn(change, 'previous') ? JSON.stringify(change.previous) : 'Value omitted'}
              {' → '}
              {Object.hasOwn(change, 'next') ? JSON.stringify(change.next) : 'Value omitted'}
            </dd>
          </div>
        ))}
        {record.context.cycleNumber !== null && (
          <><dt>SLA cycle</dt><dd>{record.context.cycleNumber}</dd></>
        )}
        {record.context.deadlineAt && (
          <>
            <dt>SLA deadline</dt>
            <dd>{new Date(record.context.deadlineAt).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</dd>
          </>
        )}
        {record.context.detectedAt && (
          <>
            <dt>Detected at</dt>
            <dd>{new Date(record.context.detectedAt).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</dd>
          </>
        )}
        {record.context.parentResourceId && (
          <><dt>Related ticket</dt><dd>{record.context.parentResourceId}</dd></>
        )}
      </dl>
    </details>
  );
}

export default function AdminAuditLogPage() {
  const { user, token, logout } = useAuth();
  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 0, total: 0 });
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({
    action: '', resourceType: '', actorId: '', resourceId: '', from: '', to: ''
  });
  const [appliedFilters, setAppliedFilters] = useState(filters);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const requestPath = buildAuditLogQuery({ page, filters: appliedFilters });

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    apiRequest(requestPath, { token })
      .then((data) => {
        if (!active) return;
        setRecords(data.auditRecords);
        setPagination(data.pagination);
      })
      .catch((requestError) => {
        if (!active) return;
        setRecords([]);
        setPagination({ page, pages: 0, total: 0 });
        setError(requestError.message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, [page, requestPath, token]);

  function applyFilters(event) {
    event.preventDefault();
    setPage(1);
    setAppliedFilters(filters);
  }

  function clearFilters() {
    const cleared = { action: '', resourceType: '', actorId: '', resourceId: '', from: '', to: '' };
    setFilters(cleared);
    setAppliedFilters(cleared);
    setPage(1);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <nav className="account-menu" aria-label="Administrator navigation">
          <NotificationNavLink />
          <Link to="/dashboard">Workspace</Link>
          <Link to="/tickets">Tickets</Link>
          <Link to="/admin/users">User management</Link>
          <Link to="/admin/sla-policies">SLA policies</Link>
          <span>{user.name} · Administrator</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </nav>
      </header>
      <main className="dashboard-content admin-users">
        <p className="eyebrow">ADMINISTRATION</p>
        <h1>Audit log</h1>
        <p className="muted">{pagination.total} record(s) · newest first</p>
        <form className="audit-filters" onSubmit={applyFilters} aria-label="Filter audit records">
          <label>
            Action
            <select value={filters.action} onChange={(event) => setFilters({ ...filters, action: event.target.value })}>
              <option value="">All actions</option>
              {ACTIONS.map((action) => <option key={action} value={action}>{formatAuditLabel(action)}</option>)}
            </select>
          </label>
          <label>
            Resource type
            <select value={filters.resourceType} onChange={(event) => setFilters({ ...filters, resourceType: event.target.value })}>
              <option value="">All resources</option>
              {RESOURCE_TYPES.map((type) => <option key={type} value={type}>{formatAuditLabel(type)}</option>)}
            </select>
          </label>
          <label>
            Actor ID
            <input maxLength="24" value={filters.actorId} onChange={(event) => setFilters({ ...filters, actorId: event.target.value })} />
          </label>
          <label>
            Resource ID
            <input maxLength="64" value={filters.resourceId} onChange={(event) => setFilters({ ...filters, resourceId: event.target.value })} />
          </label>
          <label>
            From (UTC)
            <input type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} />
          </label>
          <label>
            To (UTC)
            <input type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} />
          </label>
          <div className="audit-filter-actions">
            <button className="button button-primary" type="submit">Apply filters</button>
            <button className="button button-secondary" type="button" onClick={clearFilters}>Clear</button>
          </div>
        </form>

        <section className="user-list-panel" aria-label="Audit records">
          {error && <p className="form-error" role="alert">{error}</p>}
          {isLoading ? <p className="muted" role="status">Loading audit records…</p> : error ? null : (
            records.length === 0 ? <p className="muted">No audit records match these filters.</p> : (
              <div className="user-table-wrap">
                <table>
                  <thead>
                    <tr><th>Time (UTC)</th><th>Action</th><th>Actor</th><th>Resource</th><th>Outcome</th><th>Details</th></tr>
                  </thead>
                  <tbody>
                    {records.map((record) => (
                      <tr key={record.id}>
                        <td><time dateTime={record.occurredAt}>{new Date(record.occurredAt).toLocaleString(undefined, { timeZone: 'UTC' })} UTC</time></td>
                        <td>{formatAuditLabel(record.action)}</td>
                        <td>{record.actorId || formatAuditLabel(record.actorType)}</td>
                        <td>{record.resourceType} · {record.resourceId || '—'}</td>
                        <td>{formatAuditLabel(record.outcome)}</td>
                        <td><ChangeDetails record={record} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}
          <div className="pagination">
            <button className="button button-secondary" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => current - 1)}>Previous</button>
            <span>Page {pagination.page} of {Math.max(pagination.pages, 1)}</span>
            <button className="button button-secondary" disabled={page >= pagination.pages || isLoading} onClick={() => setPage((current) => current + 1)}>Next</button>
          </div>
        </section>
      </main>
    </div>
  );
}
