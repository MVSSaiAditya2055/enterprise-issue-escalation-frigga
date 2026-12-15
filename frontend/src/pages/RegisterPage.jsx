import { Link, useNavigate } from 'react-router-dom';
import AuthForm from '../components/AuthForm';
import { useAuth } from '../context/AuthContext';

// Public self-registration creates an employee account; privileged roles are not selectable here.
export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  async function handleRegister(details) {
    await register(details);
    navigate('/dashboard', { replace: true });
  }

  return (
    <main className="auth-layout">
      <section className="auth-card">
        <p className="eyebrow">RESOLVENOW SERVICE DESK</p>
        <h1>Create your account</h1>
        <p className="muted">Register to submit and track support requests.</p>
        <AuthForm mode="register" onSubmit={handleRegister} />
        <p className="auth-switch">Already registered? <Link to="/login">Sign in</Link></p>
      </section>
    </main>
  );
}
