import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/LazyAuthContext';
import { PortalSplash } from '@/components/portal/PortalSplash';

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

  if (isLoading) return <PortalSplash dark={darkSplash} />;

  if (!user) {
    // Redirect to login, preserving the intended destination
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (requiredRoles && requiredRoles.length > 0 && !(role && requiredRoles.includes(role))) {
    // Signed in, but this screen belongs to another role.
    return <Navigate to={role === 'front_desk' ? '/kiosk' : '/member/dashboard'} replace />;
  }

  return <>{children}</>;
}
