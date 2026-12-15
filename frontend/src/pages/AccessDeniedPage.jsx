import { Link } from 'react-router-dom';

// Explain authorization denial and give signed-in users a safe route back.
export default function AccessDeniedPage() {
  return (
    <main className="screen-message access-denied">
      <p className="eyebrow">ACCESS DENIED</p>
      <h1>You do not have permission to view this page.</h1>
      <p className="muted">If you believe you need access, contact your administrator.</p>
      <Link to="/dashboard">Return to your workspace</Link>
    </main>
  );
}
