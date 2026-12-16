import { Link, useNavigate } from 'react-router-dom';
import TicketForm from '../components/TicketForm';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import NotificationNavLink from '../components/NotificationNavLink';

// Send only editable content; the API derives ownership, initial status, assignment, and public ID.
export default function TicketCreatePage() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();

  async function createTicket(content) {
    const data = await apiRequest('/tickets', {
      token,
      method: 'POST',
      body: JSON.stringify(content)
    });
    navigate(`/tickets/${data.ticket.ticketId}`);
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <nav className="account-menu" aria-label="Ticket navigation">
          <Link to="/tickets">Tickets</Link>
          <NotificationNavLink />
          <span>{user.name}</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </nav>
      </header>
      <main className="dashboard-content ticket-content">
        <p className="eyebrow">SERVICE DESK</p>
        <h1>Create a ticket</h1>
        <p className="muted">Describe the issue so the service team can review it.</p>
        <section className="ticket-form-panel">
          <TicketForm onSubmit={createTicket} submitLabel="Create ticket" />
        </section>
      </main>
    </div>
  );
}
