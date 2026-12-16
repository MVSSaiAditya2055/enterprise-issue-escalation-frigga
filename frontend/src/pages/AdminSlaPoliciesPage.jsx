import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import NotificationNavLink from '../components/NotificationNavLink';

const PRIORITY_LABELS = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  urgent: 'Urgent'
};

const MAX_SLA_MINUTES = 525600;

// Restrict edits to administrator-authorized APIs; ticket deadlines remain on their creation snapshot.
export default function AdminSlaPoliciesPage() {
  const { user, token, logout } = useAuth();
  const [policies, setPolicies] = useState([]);
  const [values, setValues] = useState({});
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [savingPriority, setSavingPriority] = useState('');

  const loadPolicies = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const data = await apiRequest('/admin/sla-policies', { token });
      setPolicies(data.policies);
      setValues(Object.fromEntries(data.policies.map((policy) => [policy.priority, {
        responseTimeMinutes: String(policy.responseTimeMinutes),
        resolutionTimeMinutes: String(policy.resolutionTimeMinutes)
      }])));
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [token]);

  useEffect(() => { loadPolicies(); }, [loadPolicies]);

  function updateValue(priority, field, value) {
    setValues((current) => ({
      ...current,
      [priority]: { ...current[priority], [field]: value }
    }));
  }

  async function savePolicy(event, policy) {
    event.preventDefault();
    setError('');
    setNotice('');
    const form = values[policy.priority];
    const responseTimeMinutes = Number(form.responseTimeMinutes);
    const resolutionTimeMinutes = Number(form.resolutionTimeMinutes);
    if (![responseTimeMinutes, resolutionTimeMinutes].every(
      (value) => Number.isSafeInteger(value) && value >= 1 && value <= MAX_SLA_MINUTES
    )) {
      setError('SLA durations must be whole minutes between 1 and 525600.');
      return;
    }

    try {
      setSavingPriority(policy.priority);
      const data = await apiRequest(`/admin/sla-policies/${policy.priority}`, {
        token,
        method: 'PATCH',
        body: JSON.stringify({
          responseTimeMinutes,
          resolutionTimeMinutes,
          expectedVersion: policy.version
        })
      });
      setNotice(`${PRIORITY_LABELS[policy.priority]} policy updated.`);
      setPolicies((current) => current.map((item) => (
        item.priority === policy.priority ? data.policy : item
      )));
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSavingPriority('');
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
          <Link to="/admin/users">User management</Link>
          <Link to="/admin/audit-logs">Audit log</Link>
          <span>{user.name} · Administrator</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </nav>
      </header>
      <main className="dashboard-content admin-users">
        <p className="eyebrow">ADMINISTRATION</p>
        <h1>SLA policies</h1>
        <p className="muted">Durations are elapsed calendar minutes. Existing tickets retain the policy snapshot applied at creation.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        {notice && <p className="status-message" role="status">{notice}</p>}
        {isLoading ? <p className="muted">Loading SLA policies…</p> : (
          <section className="sla-policy-list" aria-label="Priority SLA policies">
            {policies.length === 0 ? <p className="muted">No SLA policies are configured.</p> : policies.map((policy) => (
              <form
                className="sla-policy-form"
                key={policy.priority}
                onSubmit={(event) => savePolicy(event, policy)}
              >
                <h2>{PRIORITY_LABELS[policy.priority]}</h2>
                <label>
                  Response time (minutes)
                  <input
                    type="number"
                    min="1"
                    max={MAX_SLA_MINUTES}
                    step="1"
                    value={values[policy.priority]?.responseTimeMinutes ?? ''}
                    onChange={(event) => updateValue(policy.priority, 'responseTimeMinutes', event.target.value)}
                    required
                  />
                </label>
                <label>
                  Resolution time (minutes)
                  <input
                    type="number"
                    min="1"
                    max={MAX_SLA_MINUTES}
                    step="1"
                    value={values[policy.priority]?.resolutionTimeMinutes ?? ''}
                    onChange={(event) => updateValue(policy.priority, 'resolutionTimeMinutes', event.target.value)}
                    required
                  />
                </label>
                <button className="button button-primary" type="submit" disabled={savingPriority === policy.priority}>
                  {savingPriority === policy.priority ? 'Saving…' : 'Save policy'}
                </button>
              </form>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
