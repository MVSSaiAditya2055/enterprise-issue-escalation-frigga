import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationNavLink from '../components/NotificationNavLink';

const ROLE_LABELS = {
  administrator: 'Administrator',
  support_manager: 'Support Manager',
  support_agent: 'Support Agent',
  employee: 'Employee'
};

const ROLE_DESCRIPTIONS = {
  administrator: 'Manage user accounts, SLA policies and service desk access.',
  support_manager: 'Assign tickets, oversee service levels and manage the support queue.',
  support_agent: 'Work tickets assigned to you and track their response and resolution targets.',
  employee: 'Create tickets, follow their status and review service-level information.'
};

// Show role-appropriate service desk capabilities.
export default function DashboardPage() {
  const { user, logout } = useAuth();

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
          <span>{user.name}</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </div>
      </header>
      <main className="dashboard-content">
        <p className="eyebrow">YOUR WORKSPACE</p>
        <h1>Hello, {user.name}</h1>
        <p className="muted">{ROLE_LABELS[user.role] || 'User'} account</p>
        <section className="welcome-panel">
          <div className="welcome-icon" aria-hidden="true">RN</div>
          <div>
            <h2>Your support desk is ready</h2>
            <p>{ROLE_DESCRIPTIONS[user.role] || 'Your workspace is ready.'}</p>
          </div>
        </section>
      </main>
    </div>
  );
}
