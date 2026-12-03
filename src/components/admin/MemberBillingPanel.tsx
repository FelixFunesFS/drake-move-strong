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

export default function MemberBillingPanel({ userId }: { userId: string }) {
  const { data, environment, error, configurationError } = useBillingData(userId);
  const queryClient = useQueryClient();
  const [delta, setDelta] = useState('1');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [refunding, setRefunding] = useState<Tables<'invoices'> | null>(null);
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
    {data?.membership && <div className="space-y-3"><div className="grid grid-cols-1 md:grid-cols-[8rem_1fr] gap-4"><div><Label htmlFor="credit-delta">Credits + / −</Label><Input id="credit-delta" type="number" min="-100" max="100" value={delta} onChange={event => setDelta(event.target.value)} /></div><div><Label htmlFor="credit-reason">Adjustment reason</Label><Input id="credit-reason" maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></div></div><Button onClick={adjust} disabled={saving}>{saving ? 'Recording…' : 'Record adjustment'}</Button></div>}
    <BillingHistory userId={userId} invoiceAction={invoice => invoice.status === 'paid' && invoice.amount_paid > invoice.refunded_amount ? <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRefunding(invoice)}>Refund</Button> : null} />
    <RefundDialog invoice={refunding} onClose={() => setRefunding(null)} />
  </section>;
}