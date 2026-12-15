import { useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

// Provision support accounts through the administrator-only API without exposing credentials after submission.
export default function AdminUserForm({ onCreated }) {
  const { token } = useAuth();
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());

    try {
      await apiRequest('/admin/users', {
        token,
        method: 'POST',
        body: JSON.stringify(values)
      });
      form.reset();
      await onCreated();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="admin-user-form" onSubmit={handleSubmit}>
      <h2>Provision a support account</h2>
      <label>Full name<input name="name" required maxLength={100} /></label>
      <label>Work email<input name="email" type="email" required maxLength={254} /></label>
      <label>
        Temporary password
        <input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
      </label>
      <label>
        Role
        <select name="role" defaultValue="support_agent">
          <option value="support_agent">Support Agent</option>
          <option value="support_manager">Support Manager</option>
        </select>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Creating account…' : 'Create support account'}
      </button>
      <p className="muted">Share the initial password with the user securely; it is not shown again.</p>
    </form>
  );
}
