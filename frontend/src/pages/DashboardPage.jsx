import { useAuth } from '../context/AuthContext';

const ROLE_LABELS = {
  administrator: 'Administrator',
  support_manager: 'Support Manager',
  support_agent: 'Support Agent',
  employee: 'Employee'
};

// Provide an honest signed-in landing page while role-specific ticket dashboards are built later.
export default function DashboardPage() {
  const { user, logout } = useAuth();

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/dashboard">ResolveNow</a>
        <div className="account-menu">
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
            <p>Ticket creation, tracking, and role-specific tools will be added in the next development phase.</p>
          </div>
        </section>
      </main>
    </div>
  );
}
