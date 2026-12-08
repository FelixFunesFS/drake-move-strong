import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { Tables } from '@/integrations/supabase/types';
import { billingRequest } from '@/lib/billingClient';

const dollars = (cents: number) => (cents / 100).toFixed(2);

/** Full or partial refund to the member's card, with an optional removal of unused class credits. Recorded in the audit log. */
export default function RefundDialog({ invoice, onClose }: { invoice: Tables<'invoices'> | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const refundable = invoice ? Math.max(0, invoice.amount_paid - invoice.refunded_amount) : 0;
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [credits, setCredits] = useState('0');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (invoice) { setAmount(dollars(refundable)); setReason(''); setCredits('0'); setError(''); } }, [invoice, refundable]);

  async function submit() {
    if (!invoice) return;
    const cents = Math.round(Number(amount) * 100);
    const remove = Number(credits);
    if (!Number.isFinite(cents) || cents < 50 || cents > refundable) { setError(`Enter an amount between $0.50 and $${dollars(refundable)}.`); return; }
    if (reason.trim().length < 5) { setError('Give a short reason (at least five characters).'); return; }
    if (!Number.isInteger(remove) || remove < 0 || remove > 100) { setError('Credits to remove must be a whole number.'); return; }
    setSaving(true); setError('');
    try {
      const result = await billingRequest<{ creditsRemoved: number }>('billing-actions', { action: 'refund', invoiceId: invoice.id, amountCents: cents, reason: reason.trim(), removeCredits: remove });
      toast.success(`Refunded $${dollars(cents)}${result.creditsRemoved ? ` and removed ${result.creditsRemoved} credit${result.creditsRemoved === 1 ? '' : 's'}` : ''}.`);
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
      onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The refund could not be made.'); }
    finally { setSaving(false); }
  }
  return (
    <Dialog open={Boolean(invoice)} onOpenChange={next => { if (!next && !saving) onClose(); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Refund payment</DialogTitle><DialogDescription>The money goes back to the card that paid{invoice?.description ? ` for ${invoice.description}` : ''}. Up to ${dollars(refundable)} can be refunded. Refunds cannot be undone.</DialogDescription></DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="refund-amount">Amount (USD)</Label><Input id="refund-amount" inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="refund-credits">Unused credits to remove</Label><Input id="refund-credits" type="number" min={0} max={100} value={credits} onChange={event => setCredits(event.target.value)} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="refund-reason">Reason (kept in the audit log)</Label><Textarea id="refund-reason" rows={3} maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </div>
        <DialogFooter><Button variant="outline" disabled={saving} onClick={onClose}>Cancel</Button><Button loading={saving} loadingText="Refunding…" variant="destructive" disabled={saving} onClick={submit}>{'Refund to card'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
