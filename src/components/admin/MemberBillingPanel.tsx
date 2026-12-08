import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useBillingData } from '@/hooks/useBillingData';
import { supabase } from '@/integrations/supabase/client';
import { BillingHistory } from '@/components/member/BillingHistory';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import type { Tables } from '@/integrations/supabase/types';
import RefundDialog from './billing/RefundDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Textarea } from '@/components/ui/textarea';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';

export default function MemberBillingPanel({ userId }: { userId: string }) {
  const { data, environment, error, configurationError } = useBillingData(userId);
  const queryClient = useQueryClient();
  const [delta, setDelta] = useState('1');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [refunding, setRefunding] = useState<Tables<'invoices'> | null>(null);
  const [cancelling, setCancelling] = useState<'period_end' | 'now' | 'resume' | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  async function cancelMembership() {
    if (!data?.membership || !cancelling) return;
    setSaving(true);
    try {
      await billingRequest('billing-actions', { action: 'admin_cancel', membershipId: data.membership.id, when: cancelling, reason: cancelReason.trim() });
      toast.success(cancelling === 'resume' ? 'Membership will keep renewing' : cancelling === 'now' ? 'Membership cancelled' : 'Membership will end after this cycle');
      setCancelling(null); setCancelReason('');
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
      window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['billing'] }), 4000);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Could not update the membership'); }
    finally { setSaving(false); }
  }
  const membership = data?.membership;
  const recurring = Boolean(membership?.stripe_subscription_id && ['active', 'past_due', 'pending', 'paused'].includes(membership.status ?? ''));
  async function adjust() {
    if (!environment || !Number.isInteger(Number(delta)) || !Number(delta) || reason.trim().length < 5) { toast.error('Enter a whole credit adjustment and a reason of at least five characters.'); return; }
    setSaving(true);
    try {
      const result = await supabase.rpc('adjust_billing_credits', { _user_id: userId, _environment: environment, _delta: Number(delta), _reason: reason.trim(), _request_id: crypto.randomUUID() });
      if (result.error) throw result.error;
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
      setReason(''); toast.success('Credit adjustment recorded');
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Adjustment failed'); }
    finally { setSaving(false); }
  }
  return <section className="space-y-6 py-6 border-b mb-6">
    <h2 className="font-hero text-xl uppercase">{environment === 'sandbox' ? 'Test billing' : 'Billing'}</h2>
    {(error || configurationError) && <p role="alert" className="text-destructive">{error?.message || configurationError}</p>}
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4"><div><p className="text-muted-foreground text-sm">Plan / status</p><p className="font-heading font-semibold">{data?.membership?.membership_plans?.name || 'No payment plan'} · {data?.membership?.status || '—'}</p></div><div><p className="text-muted-foreground text-sm">Credit wallet</p><p className="font-hero text-3xl">{data?.membership?.membership_plans?.unlimited_classes ? 'Unlimited' : data?.balance ?? '—'}</p></div></div>
    {data?.membership && <div className="space-y-3"><div className="grid grid-cols-1 md:grid-cols-[8rem_1fr] gap-4"><div><Label htmlFor="credit-delta">Credits + / −</Label><Input id="credit-delta" type="number" min="-100" max="100" value={delta} onChange={event => setDelta(event.target.value)} /></div><div><Label htmlFor="credit-reason">Adjustment reason</Label><Input id="credit-reason" maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></div></div><Button loading={saving} loadingText="Recording…" onClick={adjust} disabled={saving}>{'Record adjustment'}</Button></div>}
    {recurring && membership && (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {membership.billing_period_end && <span className="mr-2 text-muted-foreground">{membership.cancel_at_period_end ? 'Ends' : 'Renews'} {formatStudio(membership.billing_period_end, { month: 'short', day: 'numeric', year: 'numeric' })}</span>}
        {membership.cancel_at_period_end
          ? <Button size="sm" variant="outline" onClick={() => setCancelling('resume')}>Keep membership renewing</Button>
          : <Button size="sm" variant="outline" onClick={() => setCancelling('period_end')}>Cancel at end of cycle</Button>}
        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setCancelling('now')}>Cancel now</Button>
      </div>
    )}
    <ConfirmDialog open={Boolean(cancelling)} onOpenChange={open => { if (!open) setCancelling(null); }} destructive={cancelling !== 'resume'} busy={saving} confirmDisabled={cancelReason.trim().length < 5}
      title={cancelling === 'resume' ? 'Keep this membership renewing?' : cancelling === 'now' ? 'Cancel this membership now?' : 'Cancel at the end of this cycle?'}
      description={cancelling === 'resume' ? 'The scheduled cancellation is removed and billing continues as normal.' : cancelling === 'now' ? 'Access ends immediately and unused membership credits are removed. No refund is made automatically; use Refund on the payment if one is due.' : 'The member keeps access until the cycle they paid for ends, then billing stops.'}
      confirmLabel={cancelling === 'resume' ? 'Keep renewing' : cancelling === 'now' ? 'Cancel now' : 'Cancel at end of cycle'} onConfirm={cancelMembership}>
      <Textarea aria-label="Reason" rows={2} maxLength={500} placeholder="Reason (kept in the audit log)" value={cancelReason} onChange={event => setCancelReason(event.target.value)} />
    </ConfirmDialog>
    <BillingHistory userId={userId} invoiceAction={invoice => invoice.status === 'paid' && invoice.amount_paid > invoice.refunded_amount ? <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRefunding(invoice)}>Refund</Button> : null} />
    <RefundDialog invoice={refunding} onClose={() => setRefunding(null)} />
  </section>;
}