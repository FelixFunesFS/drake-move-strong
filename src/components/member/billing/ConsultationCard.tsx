import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, HeartPulse } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';

/** 1:1 coaching is arranged in person: members ask for a free mobility consultation instead of buying online. */
export default function ConsultationCard({ latest }: { latest: { status: string; created_at: string } | null | undefined }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [goals, setGoals] = useState('');
  const [availability, setAvailability] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = latest && ['new', 'contacted'].includes(latest.status);

  async function submit() {
    if (goals.trim().length < 10) { setError('Tell us a little about your goals (at least a sentence).'); return; }
    setSaving(true); setError('');
    try {
      await billingRequest('billing-actions', { action: 'request_consultation', goals: goals.trim(), availability: availability.trim() || undefined });
      toast.success('Request sent. David will reach out to set up a time.');
      setOpen(false); setGoals(''); setAvailability('');
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The request could not be sent.'); }
    finally { setSaving(false); }
  }
  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-5 text-foreground shadow-card sm:flex-row sm:items-center" aria-labelledby="consultation-heading">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"><HeartPulse className="h-6 w-6" /></span>
      <div className="flex-1">
        <h2 id="consultation-heading" className="font-heading text-lg font-semibold">1:1 coaching</h2>
        <p className="text-sm text-muted-foreground">Working around an injury or want a personal plan? Start with a free mobility consultation.</p>
      </div>
      {pending
        ? <p className="flex items-center gap-2 text-sm font-medium text-primary"><CheckCircle2 className="h-5 w-5" />Requested {formatStudio(latest!.created_at, { month: 'short', day: 'numeric' })} — we will be in touch</p>
        : <Button variant="outline" onClick={() => setOpen(true)}>Request a free consultation</Button>}
      <Dialog open={open} onOpenChange={next => { if (!saving) setOpen(next); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Free mobility consultation</DialogTitle><DialogDescription>Tell us what you want to work on and when you are usually free. We will contact you to book a time at the studio.</DialogDescription></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5"><Label htmlFor="consult-goals">What would you like help with?</Label><Textarea id="consult-goals" rows={4} maxLength={1000} value={goals} onChange={event => setGoals(event.target.value)} placeholder="For example: tight hips and a sore lower back when I squat" /></div>
            <div className="space-y-1.5"><Label htmlFor="consult-times">Best days and times (optional)</Label><Input id="consult-times" maxLength={300} value={availability} onChange={event => setAvailability(event.target.value)} placeholder="For example: weekday mornings" /></div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter><Button variant="outline" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button><Button loading={saving} loadingText="Sending…" disabled={saving} onClick={submit}>{'Send request'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
