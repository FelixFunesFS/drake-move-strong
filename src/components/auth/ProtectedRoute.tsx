import { ReactNode, useEffect } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/LazyAuthContext';
import { PortalSplash } from '@/components/portal/PortalSplash';
import { portalAccess, rememberAuthDestination } from '@/lib/authDestination';

type AppRole = 'admin' | 'coach' | 'front_desk' | 'member';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRoles?: AppRole[];
  /** Keep the loading screen dark for the always-dark studio screens. */
  darkSplash?: boolean;
}

export default function ProtectedRoute({ children, requiredRoles, darkSplash }: ProtectedRouteProps) {
  const { user, role, isLoading } = useAuth();
  const location = useLocation();
  const decision = portalAccess(isLoading, Boolean(user), role, requiredRoles);
  useEffect(() => {
    if (decision === 'sign-in') rememberAuthDestination(`${location.pathname}${location.search}${location.hash}`);
  }, [decision, location.pathname, location.search, location.hash]);

  if (decision === 'wait') return <PortalSplash dark={darkSplash} />;

  if (decision === 'sign-in') {
    // Redirect to login, preserving the intended destination
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (decision === 'denied') {
    // Signed in, but this screen belongs to another role.
    return <Navigate to={role === 'front_desk' ? '/kiosk' : '/member/dashboard'} replace />;
  }

  return <>{children}</>;
}
