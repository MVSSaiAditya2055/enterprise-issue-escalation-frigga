import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

const REFRESH_INTERVAL_MS = 30_000;

export default function NotificationNavLink() {
  const { token } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const rerunAfterFlight = useRef(false);
  const isMounted = useRef(false);
  const refreshRef = useRef(null);

  useEffect(() => {
    let active = true;
    isMounted.current = true;
    // Keep the badge current without allowing a slow request to overlap the next poll.
    async function refreshCount() {
      if (inFlight.current) {
        rerunAfterFlight.current = true;
        return;
      }
      inFlight.current = true;
      try {
        const result = await apiRequest('/notifications/unread-count', { token });
        if (active) {
          setUnreadCount(result.unreadCount);
          setError('');
        }
      } catch (requestError) {
        if (active) setError(requestError.message);
      } finally {
        inFlight.current = false;
        if (isMounted.current && rerunAfterFlight.current) {
          rerunAfterFlight.current = false;
          queueMicrotask(() => { void refreshRef.current?.(); });
        }
      }
    }

    refreshRef.current = refreshCount;
    void refreshCount();
    const timer = setInterval(() => { void refreshCount(); }, REFRESH_INTERVAL_MS);
    return () => {
      active = false;
      isMounted.current = false;
      clearInterval(timer);
    };
  }, [token]);

  return (
    <Link
      className="notification-nav-link"
      to="/notifications"
      aria-label={error ? `Notifications unavailable: ${error}` : `Notifications, ${unreadCount} unread`}
    >
      Notifications
      {error
        ? <span className="notification-count notification-count-error" title={error}>!</span>
        : unreadCount > 0 && <span className="notification-count">{unreadCount > 99 ? '99+' : unreadCount}</span>}
    </Link>
  );
}
