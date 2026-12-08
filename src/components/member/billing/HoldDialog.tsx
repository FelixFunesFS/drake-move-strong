import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';
import type { StripeEnv } from '@/lib/stripe';

interface Props { open: boolean; onOpenChange: (open: boolean) => void; environment: StripeEnv; paidThrough: string | null }

export default function HoldDialog({ open, onOpenChange, environment, paidThrough }: Props) {
  const queryClient = useQueryClient();
  const [weeks, setWeeks] = useState('4');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const starts = paidThrough ? new Date(paidThrough) : null;
  const ends = starts ? new Date(starts.getTime() + Number(weeks) * 7 * 86_400_000) : null;
  const day = (date: Date) => formatStudio(date.toISOString(), { weekday: 'short', month: 'short', day: 'numeric' });

  async function submit() {
    if (reason.trim().length < 3) { setError('Tell us briefly why you need the hold.'); return; }
    setSaving(true); setError('');
    try {
      await billingRequest('billing-actions', { action: 'request_hold', environment, weeks: Number(weeks), reason: reason.trim() });
      toast.success('Hold request sent. We will email you as soon as it is reviewed.');
      setReason(''); onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The request could not be sent.'); }
    finally { setSaving(false); }
  }
  return (
    <Dialog open={open} onOpenChange={next => { if (!saving) onOpenChange(next); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Request a membership hold</DialogTitle><DialogDescription>Travelling, injured or just need a break? A hold pauses billing and booking, and your membership resumes automatically afterwards.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="hold-weeks">How long?</Label>
            <Select value={weeks} onValueChange={setWeeks}>
              <SelectTrigger id="hold-weeks"><SelectValue /></SelectTrigger>
              <SelectContent>{Array.from({ length: 12 }, (_, index) => index + 1).map(count => <SelectItem key={count} value={String(count)}>{count} week{count === 1 ? '' : 's'}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="hold-reason">Reason</Label><Textarea id="hold-reason" rows={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} placeholder="For example: travelling for work in January" /></div>
          {starts && ends && <p className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">The hold starts when your paid cycle ends, on <strong className="text-foreground">{day(starts)}</strong>, and your membership resumes on <strong className="text-foreground">{day(ends)}</strong>. You can keep booking until the hold starts.</p>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter><Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancel</Button><Button loading={saving} loadingText="Sending…" disabled={saving} onClick={submit}>{'Send request'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
