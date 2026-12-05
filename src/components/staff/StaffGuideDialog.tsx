import { useRef, useState, type RefObject } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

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

/** Mounted with the dialog, so every opening starts again at step one. */
function GuideSteps({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const last = step === GUIDE_STEPS.length - 1;

  return (
    <>
      <DialogHeader>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Step {step + 1} of {GUIDE_STEPS.length}
        </p>
        <DialogTitle className="font-hero text-xl uppercase">{GUIDE_STEPS[step].title}</DialogTitle>
        <DialogDescription className="pt-2 text-sm leading-relaxed text-foreground/80">
          {GUIDE_STEPS[step].body}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter className="flex-row justify-between sm:justify-between">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {last ? 'Close' : 'Skip'}
        </Button>
        <div className="flex gap-2">
          {step > 0 && (
            <Button type="button" variant="outline" size="sm" onClick={() => setStep(s => s - 1)}>
              Back
            </Button>
          )}
          {last ? (
            <Button type="button" size="sm" onClick={onDone}>Got it</Button>
          ) : (
            <Button type="button" size="sm" onClick={() => setStep(s => s + 1)}>Next</Button>
          )}
        </div>
      </DialogFooter>
    </>
  );
}

interface StaffGuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where focus goes on closing when this control is on screen: on a phone the guide opens from the More menu, which closes behind it. */
  returnFocusRef?: RefObject<HTMLElement>;
}

/**
 * How Coach and Owner modes work. Opens only when staff ask for it: a dialog locks the page behind it,
 * so opening it unprompted left the portal unable to scroll.
 */
export function StaffGuideDialog({ open, onOpenChange, returnFocusRef }: StaffGuideDialogProps) {
  const openerRef = useRef<HTMLElement | null>(null);
  const onScreen = (el: HTMLElement | null | undefined) => (el?.isConnected && el.offsetParent !== null ? el : null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[calc(100%-2rem)] rounded-lg sm:max-w-md"
        onOpenAutoFocus={() => { openerRef.current = document.activeElement as HTMLElement | null; }}
        onCloseAutoFocus={(event) => {
          // The guide has no trigger element of its own, so return focus by hand instead of dropping it on the page.
          const target = onScreen(returnFocusRef?.current) ?? onScreen(openerRef.current);
          if (target) {
            event.preventDefault();
            target.focus();
          }
        }}
      >
        <GuideSteps onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
