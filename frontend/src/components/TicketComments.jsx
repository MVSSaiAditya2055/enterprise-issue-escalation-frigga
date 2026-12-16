import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { canCreateInternalNote } from '../utils/notifications';

const COMMENT_PAGE_SIZE = 50;

function formatCommentDate(value) {
  return new Date(value).toLocaleString();
}

export default function TicketComments({ ticket }) {
  const { user, token } = useAuth();
  const [comments, setComments] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [content, setContent] = useState('');
  const [visibility, setVisibility] = useState('public');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadComments = useCallback(async () => {
    setError('');
    try {
      const result = await apiRequest(
        `/tickets/${encodeURIComponent(ticket.ticketId)}/comments?page=${page}&limit=${COMMENT_PAGE_SIZE}`,
        { token }
      );
      setComments(result.comments);
      setPagination(result.pagination);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }, [page, ticket.ticketId, token]);

  useEffect(() => {
    setIsLoading(true);
    void loadComments();
  }, [loadComments]);

  async function submitComment(event) {
    event.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || trimmed.length > 5000) {
      setError('Comment must contain between 1 and 5000 characters.');
      return;
    }
    setError('');
    setIsSubmitting(true);
    try {
      await apiRequest(`/tickets/${encodeURIComponent(ticket.ticketId)}/comments`, {
        token,
        method: 'POST',
        body: JSON.stringify({ content: trimmed, visibility })
      });
      setContent('');
      const lastPage = Math.max(1, Math.ceil((pagination.total + 1) / COMMENT_PAGE_SIZE));
      if (lastPage !== page) setPage(lastPage);
      else await loadComments();
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSubmitting(false);
    }
  }

  const canWriteInternal = canCreateInternalNote(user.role, ticket.status);

  return (
    <section className="ticket-comments-panel" aria-label="Ticket comments">
      <div className="ticket-comments-heading">
        <div>
          <h2>Comments</h2>
          <p className="muted">Public updates are visible to the ticket owner. Internal notes are restricted to support staff.</p>
        </div>
        {ticket.status === 'closed' && <span className="muted">Closed tickets are read-only.</span>}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {isLoading ? <p className="muted">Loading comments…</p> : (
        <>
          <ol className="ticket-comment-list">
            {comments.map((comment) => (
              <li className={`ticket-comment ticket-comment-${comment.visibility}`} key={comment.id}>
                <div className="ticket-comment-meta">
                  <strong>{comment.author?.name || 'Former user'}</strong>
                  <span>{comment.visibility === 'internal' ? 'Internal note' : 'Public comment'}</span>
                  <time dateTime={comment.createdAt}>{formatCommentDate(comment.createdAt)}</time>
                </div>
                <p>{comment.content}</p>
              </li>
            ))}
            {comments.length === 0 && <li className="muted">No comments yet.</li>}
          </ol>
          {pagination.pages > 1 && (
            <div className="pagination">
              <button className="button button-secondary" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => current - 1)}>Older comments</button>
              <span>Page {pagination.page} of {pagination.pages}</span>
              <button className="button button-secondary" disabled={page >= pagination.pages || isLoading} onClick={() => setPage((current) => current + 1)}>Newer comments</button>
            </div>
          )}
        </>
      )}
      {ticket.status !== 'closed' && (
        <form className="ticket-comment-form" onSubmit={submitComment}>
          <label>
            {canWriteInternal ? 'Comment visibility' : 'Public comment'}
            {canWriteInternal && (
              <select value={visibility} onChange={(event) => setVisibility(event.target.value)}>
                <option value="public">Public comment</option>
                <option value="internal">Internal note</option>
              </select>
            )}
          </label>
          <label>
            Write a {visibility === 'internal' ? 'note' : 'comment'}
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              maxLength={5000}
              rows={4}
              required
              disabled={isSubmitting}
            />
          </label>
          <button className="button button-primary" type="submit" disabled={isSubmitting || !content.trim()}>
            {isSubmitting ? 'Posting…' : visibility === 'internal' ? 'Add internal note' : 'Add comment'}
          </button>
        </form>
      )}
    </section>
  );
}
