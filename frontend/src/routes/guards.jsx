import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { ErrorCard } from '../components/ui.jsx';

/** Pages for signed-in users. */
export function RequireUser() {
  const { user, exitTo, error, restore } = useAuth();
  const { pathname, search } = useLocation();
  if (user) return <Outlet />;
  if (error) return <ErrorCard error={error} onRetry={restore} />;
  return <Navigate to={exitTo ?? `/login?next=${encodeURIComponent(pathname + search)}`} replace />;
}

export function RequireAdmin() {
  const { user } = useAuth();
  return user.role === 'admin' ? <Outlet /> : <Navigate to="/dashboard" replace />;
}

/**
 * Pages for signed-out visitors. This is also what moves the browser on after a successful
 * login: back to the page that asked for it, or to onboarding / the dashboard.
 */
export function GuestOnly() {
  const { user } = useAuth();
  const { pathname, search } = useLocation();
  if (!user) return <Outlet />;

  let target = '/dashboard';
  if (pathname === '/login') {
    const next = new URLSearchParams(search).get('next');
    // Only paths inside this app, never another site.
    if (next && /^\/(?![/\\])/.test(next)) target = next;
    else if (!user.healthProfileComplete && user.role !== 'admin') target = '/onboarding/1';
  }
  return <Navigate to={target} replace />;
}
