import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import AccessDeniedPage from './pages/AccessDeniedPage';
import AdminSlaPoliciesPage from './pages/AdminSlaPoliciesPage';
import AdminAuditLogPage from './pages/AdminAuditLogPage';
import AdminUsersPage from './pages/AdminUsersPage';
import DashboardPage from './pages/DashboardPage';
import LoginPage from './pages/LoginPage';
import NotificationsPage from './pages/NotificationsPage';
import RegisterPage from './pages/RegisterPage';
import TicketCreatePage from './pages/TicketCreatePage';
import TicketDetailPage from './pages/TicketDetailPage';
import TicketListPage from './pages/TicketListPage';

// Keep public and protected screens in one route table for a clear initial application flow.
function ProtectedRoute({ children, allowedRoles }) {
  const { isLoading, user } = useAuth();

  if (isLoading) {
    return <main className="screen-message">Loading your workspace…</main>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (allowedRoles && !allowedRoles.includes(user.role)) return <AccessDeniedPage />;
  return children;
}

export default function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/" element={<Navigate to={user ? '/dashboard' : '/login'} replace />} />
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <RegisterPage />} />
      <Route
        path="/dashboard"
        element={<ProtectedRoute><DashboardPage /></ProtectedRoute>}
      />
      <Route
        path="/admin/users"
        element={<ProtectedRoute allowedRoles={['administrator']}><AdminUsersPage /></ProtectedRoute>}
      />
      <Route
        path="/admin/audit-logs"
        element={<ProtectedRoute allowedRoles={['administrator']}><AdminAuditLogPage /></ProtectedRoute>}
      />
      <Route
        path="/admin/sla-policies"
        element={<ProtectedRoute allowedRoles={['administrator']}><AdminSlaPoliciesPage /></ProtectedRoute>}
      />
      <Route
        path="/tickets"
        element={<ProtectedRoute><TicketListPage /></ProtectedRoute>}
      />
      <Route
        path="/tickets/new"
        element={<ProtectedRoute><TicketCreatePage /></ProtectedRoute>}
      />
      <Route
        path="/tickets/:ticketId"
        element={<ProtectedRoute><TicketDetailPage /></ProtectedRoute>}
      />
      <Route
        path="/notifications"
        element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>}
      />
      <Route path="/access-denied" element={<AccessDeniedPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
