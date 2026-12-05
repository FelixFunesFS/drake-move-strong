import { Link, useNavigate } from 'react-router-dom';
import { Building2, Dumbbell, Eye, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/LazyAuthContext';
import { setStoredStaffMode, type StaffMode } from '@/lib/staffMode';

interface StaffModeSwitcherProps {
  currentMode: StaffMode;
  compact?: boolean;
  /** Shows the "how the modes work" button (owners, full-width layout only). */
  onOpenGuide?: () => void;
}

export function StaffModeSwitcher({ currentMode, compact = false, onOpenGuide }: StaffModeSwitcherProps) {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();

  const switchTo = (mode: StaffMode) => {
    setStoredStaffMode(mode);
    navigate(mode === 'owner' ? '/admin/dashboard' : '/coach/dashboard');
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', !compact && 'justify-between')}>
      {isAdmin ? (
        <div
          role="group"
          aria-label="Staff workspace mode"
          className="inline-flex items-center rounded-lg border border-border bg-muted p-1"
        >
          <button
            type="button"
            onClick={() => switchTo('coach')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
              currentMode === 'coach'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Dumbbell className="h-3.5 w-3.5" />
            Coach
          </button>
          <button
            type="button"
            onClick={() => switchTo('owner')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
              currentMode === 'owner'
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Building2 className="h-3.5 w-3.5" />
            Owner
          </button>
        </div>
      ) : (
        <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted px-2.5 py-1 text-xs font-semibold text-foreground">
          <Dumbbell className="h-3.5 w-3.5" />
          Coach Mode
        </span>
      )}

      {!compact && (
        <div className="flex items-center gap-1">
          <Link
            to="/member/dashboard"
            title="Preview Member View"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Member view</span>
          </Link>
          {isAdmin && onOpenGuide && (
            <button
              type="button"
              onClick={onOpenGuide}
              aria-label="How Coach and Owner modes work"
              title="How Coach & Owner modes work"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
