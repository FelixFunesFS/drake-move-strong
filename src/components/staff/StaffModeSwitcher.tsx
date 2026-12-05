import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Dumbbell, Eye, HelpCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/LazyAuthContext';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  getStaffGuideDismissed,
  setStaffGuideDismissed,
  setStoredStaffMode,
  type StaffMode,
} from '@/lib/staffMode';

const GUIDE_STEPS = [
  {
    title: 'Coach Mode — On the Floor',
    body: 'Use Coach Mode before and during class for check-in rosters, first-timer and health badges, workouts, and member progress. When a class you teach starts within 30 minutes, the app opens here automatically.',
  },
  {
    title: 'Owner Mode — Run the Business',
    body: 'Use Owner Mode outside class times for Today’s revenue, failed payments, memberships, reports, messaging, schedule setup, and launch settings.',
  },
  {
    title: 'One Tap to Switch, Always Safe',
    body: 'Switch between Coach, Owner, and Member view anytime from the top bar. Coaches you add later only see Coach Mode — Owner screens stay hidden and locked by database roles.',
  },
];

interface StaffModeSwitcherProps {
  currentMode: StaffMode;
  compact?: boolean;
}

export function StaffModeSwitcher({ currentMode, compact = false }: StaffModeSwitcherProps) {
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const [guideOpen, setGuideOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    // The layout renders this switcher twice (phone header and desktop sidebar). Only the one on screen opens the guide;
    // two open dialogs would stack and hide each other from screen readers.
    const onScreen = window.matchMedia('(min-width: 768px)').matches !== compact;
    if (isAdmin && onScreen && !getStaffGuideDismissed()) {
      setGuideOpen(true);
    }
  }, [isAdmin, compact]);

  const switchTo = (mode: StaffMode) => {
    setStoredStaffMode(mode);
    navigate(mode === 'owner' ? '/admin/dashboard' : '/coach/dashboard');
  };

  const dismissGuide = () => {
    setStaffGuideDismissed(true);
    setGuideOpen(false);
    setStep(0);
  };

  return (
    <>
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
            {isAdmin && (
              <button
                type="button"
                onClick={() => { setStep(0); setGuideOpen(true); }}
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

      <Dialog open={guideOpen} onOpenChange={(open) => { if (!open) dismissGuide(); }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Step {step + 1} of {GUIDE_STEPS.length}
            </p>
            <DialogTitle className="font-hero text-xl uppercase">
              {GUIDE_STEPS[step].title}
            </DialogTitle>
            <DialogDescription className="pt-2 text-sm leading-relaxed text-foreground/80">
              {GUIDE_STEPS[step].body}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-row justify-between sm:justify-between">
            <Button type="button" variant="ghost" size="sm" onClick={dismissGuide}>
              Skip
            </Button>
            <div className="flex gap-2">
              {step > 0 && (
                <Button type="button" variant="outline" size="sm" onClick={() => setStep(s => s - 1)}>
                  Back
                </Button>
              )}
              {step < GUIDE_STEPS.length - 1 ? (
                <Button type="button" size="sm" onClick={() => setStep(s => s + 1)}>
                  Next
                </Button>
              ) : (
                <Button type="button" size="sm" onClick={dismissGuide}>
                  Got it
                </Button>
              )}
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
