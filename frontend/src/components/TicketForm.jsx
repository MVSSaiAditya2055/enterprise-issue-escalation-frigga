import { useState } from 'react';

const CATEGORIES = [
  ['account_access', 'Account access'],
  ['hardware', 'Hardware'],
  ['software', 'Software'],
  ['network', 'Network'],
  ['other', 'Other']
];

const PRIORITIES = [
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
  ['urgent', 'Urgent']
];

// Keep create/edit submissions limited to ticket content fields, never server-owned values.
export default function TicketForm({ initialTicket, onSubmit, submitLabel }) {
  const [values, setValues] = useState({
    title: initialTicket?.title || '',
    description: initialTicket?.description || '',
    category: initialTicket?.category || 'other',
    priority: initialTicket?.priority || 'medium'
  });
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField(event) {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await onSubmit(values);
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="ticket-form" onSubmit={handleSubmit}>
      <label>
        Title
        <input name="title" value={values.title} onChange={updateField} required minLength={3} maxLength={160} />
      </label>
      <label>
        Description
        <textarea name="description" value={values.description} onChange={updateField} required maxLength={10000} rows={7} />
      </label>
      <label>
        Category
        <select name="category" value={values.category} onChange={updateField}>
          {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>
        Priority
        <select name="priority" value={values.priority} onChange={updateField}>
          {PRIORITIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary" type="submit" disabled={isSubmitting}>
        {isSubmitting ? 'Saving…' : submitLabel}
      </button>
    </form>
  );
}
