import { Link, useNavigate } from 'react-router-dom';
import AuthForm from '../components/AuthForm';
import { useAuth } from '../context/AuthContext';

// Allow registered employees to authenticate and continue to their role-aware workspace.
export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  async function handleLogin(credentials) {
    await login(credentials);
    navigate('/dashboard', { replace: true });
  }

  return (
    <main className="auth-layout">
      <section className="auth-card">
        <p className="eyebrow">RESOLVENOW SERVICE DESK</p>
        <h1>Welcome back</h1>
        <p className="muted">Sign in to follow your support requests.</p>
        <AuthForm mode="login" onSubmit={handleLogin} />
        <p className="auth-switch">New to ResolveNow? <Link to="/register">Create an account</Link></p>
      </section>
    </main>
  );
}
