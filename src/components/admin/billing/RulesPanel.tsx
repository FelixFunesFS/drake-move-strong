import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Save, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

const AUDIT_LABEL: Record<string, string> = {
  'settings.update': 'Settings updated', 'credits.adjust': 'Credit adjustment', 'billing.refund': 'Refund', 'policy.publish': 'Policies published',
  'membership.hold_approved': 'Hold approved', 'membership.hold_declined': 'Hold declined', 'membership.hold_ended': 'Hold ended early', 'membership.hold_cancelled': 'Hold cancelled',
  'membership.plan_upgrade': 'Plan upgraded', 'membership.plan_downgrade_scheduled': 'Plan downgrade scheduled', 'membership.plan_change_cancelled': 'Plan change cancelled',
};

/** Credit rollover, booking window and the recent settings/credit audit trail. */
export default function RulesPanel() {
  const queryClient = useQueryClient();
  const [rollover, setRollover] = useState(false);
  const [maximum, setMaximum] = useState('4');
  const [days, setDays] = useState('30');
  const [minutes, setMinutes] = useState('15');
  const [saving, setSaving] = useState(false);
  const { data, isLoading, error } = useQuery({ queryKey: ['billing-settings'], queryFn: async () => {
    const result = await supabase.from('app_settings').select('*').eq('id', 1).single();
    if (result.error) throw result.error;
    return result.data;
  } });
  useEffect(() => { if (data) { setRollover(data.credit_rollover_enabled); setMaximum(String(data.credit_rollover_max)); setDays(String(data.booking_window_days)); setMinutes(String(data.booking_cutoff_minutes)); } }, [data]);
  const { data: audit } = useQuery({ queryKey: ['billing-settings-audit'], queryFn: async () => {
    const result = await supabase.from('audit_log').select('id,action,reason,created_at').order('created_at', { ascending: false }).limit(20);
    if (result.error) throw result.error;
    return result.data;
  } });
  async function save() {
    const values = [Number(maximum), Number(days), Number(minutes)];
    if (values.some(value => !Number.isInteger(value)) || values[0] < 0 || values[1] < 1 || values[1] > 365 || values[2] < 0 || values[2] > 1440) { toast.error('Enter valid whole-number settings.'); return; }
    setSaving(true);
    try {
      const result = await supabase.from('app_settings').update({ credit_rollover_enabled: rollover, credit_rollover_max: values[0], booking_window_days: values[1], booking_cutoff_minutes: values[2], late_cancel_enabled: false }).eq('id', 1);
      if (result.error) throw result.error;
      await Promise.all([queryClient.invalidateQueries({ queryKey: ['billing-settings'] }), queryClient.invalidateQueries({ queryKey: ['billing-settings-audit'] })]);
      toast.success('Membership settings saved');
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Could not save settings'); }
    finally { setSaving(false); }
  }
  return <div className="max-w-3xl space-y-8">
    {isLoading && <Loader2 className="h-6 w-6 animate-spin" aria-label="Loading settings" />}
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    <section className="border-y py-6 space-y-5"><h2 className="font-heading text-xl font-semibold">Class credits</h2>
      <div className="flex items-center justify-between gap-5"><div><Label htmlFor="rollover-enabled">Credit rollover</Label><p className="text-sm text-muted-foreground">Carry unused credits into the next paid cycle.</p></div><Switch id="rollover-enabled" checked={rollover} onCheckedChange={setRollover} disabled={isLoading || !!error} /></div>
      <div className="max-w-xs space-y-2"><Label htmlFor="rollover-max">Maximum credits carried over</Label><Input id="rollover-max" type="number" min="0" disabled={!rollover} value={maximum} onChange={event => setMaximum(event.target.value)} /></div>
      <p className="text-sm text-muted-foreground">Changes apply at the next renewal. Foundation receives eight new credits each paid cycle.</p>
    </section>
    <section className="space-y-5"><h2 className="font-heading text-xl font-semibold">Booking window</h2><div className="grid grid-cols-1 md:grid-cols-2 gap-5"><div className="space-y-2"><Label htmlFor="booking-days">Days ahead</Label><Input id="booking-days" type="number" min="1" max="365" value={days} onChange={event => setDays(event.target.value)} /></div><div className="space-y-2"><Label htmlFor="booking-cutoff">Minutes before class</Label><Input id="booking-cutoff" type="number" min="0" max="1440" value={minutes} onChange={event => setMinutes(event.target.value)} /></div></div><p className="text-sm text-muted-foreground">Studio timezone: America/New_York. Late-cancel and no-show penalties are not enabled.</p></section>
    <section className="border-t pt-6 space-y-2"><h2 className="font-heading text-xl font-semibold">Text reminders</h2><p>Sending number: {data?.sms_sender_number || '(854) 220-0587'}</p><p className="text-sm text-muted-foreground">Sending is off until US messaging registration, SMS Pumping Protection and destination permissions are verified.</p></section>
    <Button loading={saving} loadingText="Saving…" onClick={save} disabled={saving || isLoading || !!error}><Save className="mr-2 h-4 w-4" />{'Save settings'}</Button>
    <section className="border-t pt-6"><h2 className="font-heading text-xl font-semibold mb-4">Recent activity</h2><div className="divide-y">{audit?.map(entry => <div key={entry.id} className="py-3"><p>{AUDIT_LABEL[entry.action] ?? entry.action.replace(/[._]/g, ' ')}{entry.reason ? ` · ${entry.reason}` : ''}</p><p className="text-sm text-muted-foreground">{new Date(entry.created_at).toLocaleString()}</p></div>)}</div></section>
  </div>;
}