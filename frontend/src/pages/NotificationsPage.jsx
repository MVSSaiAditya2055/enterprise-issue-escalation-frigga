import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import NotificationNavLink from '../components/NotificationNavLink';
import { notificationTicketPath } from '../utils/notifications';

const PAGE_SIZE = 25;
const REFRESH_INTERVAL_MS = 30_000;

function formatNotificationDate(value) {
  return new Date(value).toLocaleString();
}

export default function NotificationsPage() {
  const { user, token, logout } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const inFlight = useRef(false);
  const rerunAfterFlight = useRef(false);
  const isMounted = useRef(true);
  const refreshRef = useRef(null);

  const refresh = useCallback(async () => {
    if (inFlight.current) {
      rerunAfterFlight.current = true;
      return;
    }
    inFlight.current = true;
    try {
      const [list, count] = await Promise.all([
        apiRequest(`/notifications?page=${page}&limit=${PAGE_SIZE}`, { token }),
        apiRequest('/notifications/unread-count', { token })
      ]);
      if (!isMounted.current) return;
      setNotifications(list.notifications);
      setPagination(list.pagination);
      setUnreadCount(count.unreadCount);
      setError('');
    } catch (loadError) {
      if (isMounted.current) setError(loadError.message);
    } finally {
      inFlight.current = false;
      if (isMounted.current) setIsLoading(false);
      if (isMounted.current && rerunAfterFlight.current) {
        rerunAfterFlight.current = false;
        queueMicrotask(() => { void refreshRef.current?.(); });
      }
    }
  }, [page, token]);
  refreshRef.current = refresh;

  useEffect(() => {
    isMounted.current = true;
    setIsLoading(true);
    // Refresh on entry and periodically; one request pair at a time avoids piling up on slow connections.
    void refresh();
    const timer = setInterval(() => { void refresh(); }, REFRESH_INTERVAL_MS);
    return () => {
      isMounted.current = false;
      clearInterval(timer);
    };
  }, [refresh]);

  async function markRead(notificationId) {
    setError('');
    setIsUpdating(true);
    try {
      const { notification } = await apiRequest(`/notifications/${encodeURIComponent(notificationId)}/read`, {
        token,
        method: 'PATCH'
      });
      const wasUnread = notifications.some((item) => item.id === notificationId && !item.isRead);
      setNotifications((current) => current.map((item) => (
        item.id === notificationId ? notification : item
      )));
      if (wasUnread) setUnreadCount((current) => Math.max(0, current - 1));
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setIsUpdating(false);
    }
  }

  async function markAllRead() {
    setError('');
    setIsUpdating(true);
    try {
      await apiRequest('/notifications/read-all', { token, method: 'PATCH' });
      setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch (updateError) {
      setError(updateError.message);
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand" to="/dashboard">ResolveNow</Link>
        <nav className="account-menu" aria-label="Notification navigation">
          <Link to="/tickets">Tickets</Link>
          <NotificationNavLink />
          {user.role === 'administrator' && <Link to="/admin/users">User management</Link>}
          {user.role === 'administrator' && <Link to="/admin/sla-policies">SLA policies</Link>}
          <span>{user.name}</span>
          <button className="button button-secondary" onClick={logout}>Sign out</button>
        </nav>
      </header>
      <main className="dashboard-content ticket-content">
        <div className="ticket-page-heading">
          <div>
            <p className="eyebrow">SERVICE DESK</p>
            <h1>Notifications</h1>
            <p className="muted">{unreadCount} unread notification(s)</p>
          </div>
          <button
            className="button button-secondary"
            type="button"
            disabled={isUpdating || unreadCount === 0}
            onClick={markAllRead}
          >
            Mark all as read
          </button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {isLoading ? <p className="muted">Loading notifications…</p> : (
          <section className="notification-list-panel" aria-label="Notification list">
            {notifications.length === 0 ? <p className="muted">No notifications to display.</p> : (
              <ol className="notification-list">
                {notifications.map((notification) => (
                  <li className={notification.isRead ? 'notification-item is-read' : 'notification-item'} key={notification.id}>
                    <div>
                      <p>{notification.message}</p>
                      <time dateTime={notification.createdAt}>{formatNotificationDate(notification.createdAt)}</time>
                    </div>
                    <div className="notification-actions">
                      {notificationTicketPath(notification) && (
                        <Link to={notificationTicketPath(notification)}>View ticket</Link>
                      )}
                      {!notification.isRead && (
                        <button
                          className="button button-secondary"
                          type="button"
                          disabled={isUpdating}
                          onClick={() => markRead(notification.id)}
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
        <div className="pagination">
          <button className="button button-secondary" disabled={page <= 1 || isLoading} onClick={() => setPage((current) => current - 1)}>Previous</button>
          <span>Page {pagination.page} of {Math.max(pagination.pages, 1)}</span>
          <button className="button button-secondary" disabled={page >= pagination.pages || isLoading} onClick={() => setPage((current) => current + 1)}>Next</button>
        </div>
      </main>
    </div>
  );
}
