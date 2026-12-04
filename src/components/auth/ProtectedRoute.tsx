import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/LazyAuthContext';
import { Loader2 } from 'lucide-react';

type AppRole = 'admin' | 'coach' | 'front_desk' | 'member';

interface ProtectedRouteProps {
  children: ReactNode;
  requiredRoles?: AppRole[];
}

export default function ProtectedRoute({ children, requiredRoles }: ProtectedRouteProps) {
  const { user, role, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-drake-dark text-white px-6" role="status" aria-live="polite">
        <div className="flex flex-col items-center gap-4 text-center">
          <p className="font-hero text-2xl uppercase tracking-[0.18em] text-drake-gold">Drake Fitness</p>
          <Loader2 className="h-7 w-7 animate-spin text-white/80" aria-hidden />
          <p className="text-sm text-white/65">Opening your account…</p>
        </div>
      </div>
    );
  }

  if (!user) {
    // Redirect to login, preserving the intended destination
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  // If specific roles are required, check if user has one of them
  if (requiredRoles && requiredRoles.length > 0) {
    const hasRequiredRole = role && requiredRoles.includes(role);
    
    if (!hasRequiredRole) {
      // User is logged in but doesn't have required role
      return <Navigate to={role === 'front_desk' ? '/kiosk' : '/member/dashboard'} replace />;
    }
  }

  return <>{children}</>;
}
