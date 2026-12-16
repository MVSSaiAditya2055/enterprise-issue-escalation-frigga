import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import NotificationNavLink from '../components/NotificationNavLink';
import AdminUserForm from '../components/AdminUserForm';

const ROLE_LABELS = {
  administrator: 'Administrator',
  support_manager: 'Support Manager',
  support_agent: 'Support Agent',
  employee: 'Employee'
};

// Load and manage users through administrator-authorized APIs; backend rules remain the security boundary.
export default function AdminUsersPage() {
  const { user, token, logout } = useAuth();
  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  const loadUsers = useCallback(async (page = 1) => {
    setIsLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), limit: '25' });
    if (search.trim()) params.set('search', search.trim());
    if (roleFilter) params.set('role', roleFilter);

    try {
      const data = await apiRequest(`/admin/users?${params}`, { token });
      setUsers(data.users);
      setPagination(data.pagination);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [roleFilter, search, token]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  async function updateUser(target, changes) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/admin/users/${target.id}`, {
        token,
        method: 'PATCH',
        body: JSON.stringify(changes)
      });
      setNotice(`Updated ${target.name}.`);
      await loadUsers(pagination.page);
    } catch (updateError) {
      setError(updateError.message);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <nav className="account-menu" aria-label="Administrator navigation">
          <NotificationNavLink />
          <Link to="/dashboard">Workspace</Link>
          <Link to="/tickets">Tickets</Link>
          <Link to="/tickets/new">Create ticket</Link>
          <Link to="/admin/sla-policies">SLA policies</Link>
          <Link to="/admin/audit-logs">Audit log</Link>
          <span>{user.name} · Administrator</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </nav>
      </header>
      <main className="dashboard-content admin-users">
        <p className="eyebrow">ADMINISTRATION</p>
        <h1>User management</h1>
        <p className="muted">Manage service desk accounts. Existing administrator accounts cannot be changed here.</p>
        <AdminUserForm onCreated={() => loadUsers(1)} />

        <section className="user-list-panel" aria-labelledby="registered-users-heading">
          <div className="user-list-heading">
            <div>
              <h2 id="registered-users-heading">Registered users</h2>
              <p className="muted">{pagination.total} account(s)</p>
            </div>
            <form className="user-filters" onSubmit={(event) => { event.preventDefault(); loadUsers(1); }}>
              <label>Search<input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={100} /></label>
              <label>
                Role
                <select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
                  <option value="">All roles</option>
                  {Object.entries(ROLE_LABELS).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
                </select>
              </label>
              <button className="button button-secondary" type="submit">Apply</button>
            </form>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          {notice && <p className="status-message" role="status">{notice}</p>}
          {isLoading ? <p className="muted">Loading users…</p> : (
            <div className="user-table-wrap">
              <table>
                <thead>
                  <tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {users.map((target) => (
                    <tr key={target.id}>
                      <td>{target.name}</td>
                      <td>{target.email}</td>
                      <td>
                        {target.role === 'administrator' ? ROLE_LABELS[target.role] : (
                          <select
                            aria-label={`Role for ${target.name}`}
                            value={target.role}
                            onChange={(event) => updateUser(target, { role: event.target.value })}
                          >
                            {Object.entries(ROLE_LABELS).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
                          </select>
                        )}
                      </td>
                      <td>{target.isActive ? 'Active' : 'Inactive'}</td>
                      <td>
                        {target.role !== 'administrator' && (
                          <button
                            className="button button-secondary"
                            onClick={() => updateUser(target, { isActive: !target.isActive })}
                          >
                            {target.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {users.length === 0 && <tr><td colSpan="5">No users match these filters.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          <div className="pagination">
            <button className="button button-secondary" disabled={pagination.page <= 1 || isLoading} onClick={() => loadUsers(pagination.page - 1)}>Previous</button>
            <span>Page {pagination.page} of {Math.max(pagination.pages, 1)}</span>
            <button className="button button-secondary" disabled={pagination.page >= pagination.pages || isLoading} onClick={() => loadUsers(pagination.page + 1)}>Next</button>
          </div>
        </section>
      </main>
    </div>
  );
}
