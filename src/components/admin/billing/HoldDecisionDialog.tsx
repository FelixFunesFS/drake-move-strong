import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Hold } from '@/hooks/useMemberRequests';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';

export type HoldDecision = { hold: Hold; mode: 'approve' | 'decline' | 'end' };
const day = (value: string) => formatStudio(value, { weekday: 'short', month: 'short', day: 'numeric' });
const TITLE = { approve: 'Approve hold', decline: 'Decline hold', end: 'End hold early' } as const;
const CONFIRM = { approve: 'Approve hold', decline: 'Decline request', end: 'End hold' } as const;

function DecisionForm({ hold, mode, onClose }: HoldDecision & { onClose: () => void }) {
  const queryClient = useQueryClient();
  const [weeks, setWeeks] = useState(String(hold.weeks));
  const [note, setNote] = useState('');
  const decide = useMutation({
    mutationFn: async () => {
      const memberNote = note.trim() || undefined;
      if (mode === 'end') {
        const result = await billingRequest<{ billing: string }>('billing-actions', { action: 'end_hold', holdId: hold.id, note: memberNote });
        return result.billing === 'resume_now' ? 'Hold ended. The member was billed for a new cycle today.' : 'Hold cancelled. Billing continues on the original date.';
      }
      const count = Number(weeks);
      if (mode === 'approve' && (!Number.isInteger(count) || count < 1 || count > 12)) throw new Error('A hold lasts 1 to 12 weeks.');
      await billingRequest('billing-actions', { action: 'decide_hold', holdId: hold.id, approve: mode === 'approve', weeks: mode === 'approve' ? count : undefined, note: memberNote });
      return mode === 'approve' ? 'Hold approved. The member has been emailed.' : 'Hold declined. The member has been emailed.';
    },
    onSuccess: message => { toast.success(message); void queryClient.invalidateQueries({ queryKey: ['admin-requests'] }); onClose(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const paidThrough = hold.memberships?.billing_period_end;
  const previewEnd = paidThrough && Number(weeks) > 0 ? new Date(new Date(paidThrough).getTime() + Number(weeks) * 7 * 86_400_000).toISOString() : null;

  return (
    <Dialog open onOpenChange={next => { if (!next && !decide.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{TITLE[mode]}</DialogTitle>
          <DialogDescription>
            {mode === 'approve' && 'Billing pauses from the end of the paid cycle until the hold ends, then renews automatically. The member cannot book classes inside the hold.'}
            {mode === 'decline' && 'The membership continues as normal and the member is emailed.'}
            {mode === 'end' && (hold.starts_at && new Date(hold.starts_at).getTime() > Date.now() ? 'The hold has not started yet, so billing simply continues on the original renewal date.' : 'The member is charged for a new 4-week cycle today and can book again right away.')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {mode === 'approve' && (
            <div className="space-y-1.5">
              <Label htmlFor="hold-decision-weeks">Weeks (1–12)</Label>
              <Input id="hold-decision-weeks" type="number" min={1} max={12} value={weeks} onChange={event => setWeeks(event.target.value)} className="w-28" />
              {paidThrough && previewEnd && <p className="text-sm text-muted-foreground">On hold {day(paidThrough)} to {day(previewEnd)}.</p>}
            </div>
          )}
          <div className="space-y-1.5"><Label htmlFor="hold-decision-note">Note to the member (optional)</Label><Textarea id="hold-decision-note" rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={decide.isPending} onClick={onClose}>Cancel</Button>
          <Button loading={decide.isPending} loadingText="Saving…" variant={mode === 'approve' ? 'default' : 'destructive'} disabled={decide.isPending} onClick={() => decide.mutate()}>{CONFIRM[mode]}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Approve, decline or end a membership hold. The payment provider is updated first, then the member is emailed. */
export function HoldDecisionDialog({ decision, onClose }: { decision: HoldDecision | null; onClose: () => void }) {
  return decision ? <DecisionForm key={`${decision.hold.id}:${decision.mode}`} {...decision} onClose={onClose} /> : null;
}
