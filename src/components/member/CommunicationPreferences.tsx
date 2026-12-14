import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';

export default function CommunicationPreferences() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const [reminders, setReminders] = useState(true);
  const [marketing, setMarketing] = useState(true);
  const [sms, setSms] = useState(false);
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ['communication-preferences', user?.id],
    enabled: Boolean(user),
    queryFn: async () => {
      const result = await supabase.from('communication_preferences').select('email_opt_in,email_marketing,sms_opt_in,sms_phone,consent_version').eq('user_id', user!.id).maybeSingle();
      if (result.error) throw result.error;
      return result.data;
    },
  });
  useEffect(() => {
    if (!data) return;
    setReminders(data.email_opt_in); setMarketing(data.email_marketing); setSms(data.sms_opt_in); setPhone(data.sms_phone || profile?.phone || '');
  }, [data, profile?.phone]);

  async function save() {
    if (!user) return;
    const digits = phone.replace(/\D/g, '');
    const normalized = digits.length === 10 ? `+1${digits}` : digits.length === 11 && digits.startsWith('1') ? `+${digits}` : '';
    if (sms && !normalized) { toast.error('Enter a valid US mobile number to get text alerts.'); return; }
    setSaving(true);
    try {
      const result = await supabase.from('communication_preferences').upsert({
        user_id: user.id, email_opt_in: reminders, email_marketing: marketing, sms_opt_in: sms, sms_phone: normalized || null,
        consent_version: sms ? 'drake-sms-v1' : data?.consent_version || null,
      });
      if (result.error) throw result.error;
      await queryClient.invalidateQueries({ queryKey: ['communication-preferences'] });
      toast.success('Message preferences saved');
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : 'Could not save preferences');
    } finally { setSaving(false); }
  }

  const disabled = isLoading || Boolean(error);
  const rows = [
    { id: 'email-reminders', label: 'Class and renewal reminders', hint: 'Emails 24 hours and 2 hours before class, renewal notices and low-credit alerts.', checked: reminders, onChange: setReminders },
    { id: 'email-marketing', label: 'Tips, offers and milestones', hint: 'Welcome notes, member offers and celebrations. At most one a day.', checked: marketing, onChange: setMarketing },
  ];
  return (
    <section className="space-y-5 border-t pt-8" aria-labelledby="message-preferences">
      <div>
        <h2 id="message-preferences" className="font-hero text-xl uppercase">Message preferences</h2>
        <p className="mt-1 text-sm text-muted-foreground">Booking confirmations, class changes and billing notices are always sent so you never miss something important.</p>
      </div>
      {error && <p role="alert" className="text-destructive">{error.message}</p>}
      {rows.map(row => (
        <div key={row.id} className="flex items-center justify-between gap-4">
          <div><Label htmlFor={row.id}>{row.label}</Label><p className="text-sm text-muted-foreground">{row.hint}</p></div>
          <Switch id={row.id} checked={row.checked} onCheckedChange={row.onChange} disabled={disabled} />
        </div>
      ))}
      <div className="space-y-2"><Label htmlFor="sms-phone">Mobile number</Label><Input id="sms-phone" type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} /></div>
      <div className="flex items-center justify-between gap-4">
        <div><Label htmlFor="sms-messages">Text alerts</Label><p className="text-sm text-muted-foreground">Waitlist spots, class changes or weather closures, payment problems, and one check-in after your first class. No routine class reminders.</p></div>
        <Switch id="sms-messages" checked={sms} onCheckedChange={setSms} disabled={disabled} />
      </div>
      <p className="text-sm text-muted-foreground">By turning on texts, you agree to receive automated class and billing messages from Drake Fitness at this number. Consent is not required to purchase. Message frequency varies; message and data rates may apply. Reply STOP to unsubscribe or HELP for help. No texts are sent between 9 PM and 8 AM Eastern.</p>
      <Button onClick={save} disabled={saving || disabled}>{saving ? 'Saving…' : 'Save preferences'}</Button>
    </section>
  );
}
