import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useChallengeActions } from '@/hooks/useChallenges';
import { amountWithUnit, boardName, formatChallengeDates, type Challenge, type ChallengePace } from '@/lib/challenges';

interface JoinDialogProps { challenge: Challenge; pace: ChallengePace; open: boolean; onOpenChange: (open: boolean) => void }

/** The one decision before joining: whether the member's name appears on the studio board. */
export function JoinDialog({ challenge, pace, open, onOpenChange }: JoinDialogProps) {
  const { profile } = useAuth();
  const { join } = useChallengeActions();
  const [onBoard, setOnBoard] = useState(true);
  const perDay = pace.perDayToFinish ?? pace.dailyTarget;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-hero text-2xl uppercase tracking-normal">Join the {challenge.title}</DialogTitle>
          <DialogDescription>Free with your membership. {formatChallengeDates(challenge)}.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2 rounded-lg bg-surface-2 p-4 text-sm">
          <li><strong className="font-semibold">The goal:</strong> {amountWithUnit(challenge, challenge.target)}{pace.phase !== 'upcoming' && pace.daysLeft > 0 ? ` in the ${pace.daysLeft} ${pace.daysLeft === 1 ? 'day' : 'days'} left` : ''}.</li>
          <li><strong className="font-semibold">The pace:</strong> about {amountWithUnit(challenge, perDay)} a day.</li>
          <li><strong className="font-semibold">Honour system:</strong> log what you did, in class or on your own.</li>
        </ul>
        {challenge.show_board && (
          <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
            <label htmlFor="join-board" className="text-sm">
              <span className="font-medium">Show me on the studio board</span>
              <span className="block text-xs text-muted-foreground">Members and coaches see you as “{boardName(profile?.first_name, profile?.last_name)}” with your total. You can turn this off at any time.</span>
            </label>
            <Switch id="join-board" checked={onBoard} onCheckedChange={setOnBoard} />
          </div>
        )}
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Not now</Button>
          <Button variant="gold" disabled={join.isPending} onClick={() => join.mutate({ challenge, onBoard: challenge.show_board ? onBoard : false }, { onSuccess: () => onOpenChange(false) })}>{join.isPending ? 'Joining…' : 'Join challenge'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
