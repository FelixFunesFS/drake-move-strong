import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/LazyAuthContext';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';

export default function CommunicationPreferences() {
  const { user, profile } = useAuth();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState(true);
  const [sms, setSms] = useState(false);
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);
  const { data, isLoading, error } = useQuery({
    queryKey: ['communication-preferences', user?.id], enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const result = await supabase.from('communication_preferences').select('*').eq('user_id', user.id).maybeSingle();
      if (result.error) throw result.error;
      return result.data;
    },
  });
  useEffect(() => { if (data) { setEmail(data.email_opt_in); setSms(data.sms_opt_in); setPhone(data.sms_phone || profile?.phone || ''); } }, [data, profile?.phone]);
  async function save() {
    if (!user) return;
    const digits = phone.replace(/\D/g, '');
    const normalized = digits.length === 10 ? `+1${digits}` : digits.length === 11 && digits.startsWith('1') ? `+${digits}` : '';
    if (sms && !normalized) { toast.error('Enter a valid US phone number for text messages.'); return; }
    setSaving(true);
    try {
      const result = await supabase.from('communication_preferences').upsert({ user_id: user.id, email_opt_in: email, sms_opt_in: sms, sms_phone: normalized || null, consent_version: sms ? 'drake-sms-v1' : data?.consent_version || null });
      if (result.error) throw result.error;
      await queryClient.invalidateQueries({ queryKey: ['communication-preferences'] });
      toast.success('Message preferences saved');
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'Could not save preferences'); }
    finally { setSaving(false); }
  }
  return <section className="space-y-5 border-t pt-8">
    <h2 className="font-hero text-xl uppercase">Message preferences</h2>
    {error && <p role="alert" className="text-destructive">{error.message}</p>}
    <div className="flex items-center justify-between gap-4"><Label htmlFor="email-messages">Email offers and updates</Label><Switch id="email-messages" checked={email} onCheckedChange={setEmail} disabled={isLoading || !!error} /></div>
    <div className="space-y-2"><Label htmlFor="sms-phone">Mobile number</Label><Input id="sms-phone" type="tel" autoComplete="tel" value={phone} onChange={event => setPhone(event.target.value)} placeholder="(843) 555-0123" /></div>
    <div className="flex items-center justify-between gap-4"><Label htmlFor="sms-messages">Text reminders and offers</Label><Switch id="sms-messages" checked={sms} onCheckedChange={setSms} disabled={isLoading || !!error} /></div>
    <p className="text-sm text-muted-foreground">By enabling texts, you agree to receive automated class, billing and promotional messages from Drake Fitness. Consent is not required to purchase. Message frequency varies; message and data rates may apply. Reply STOP to unsubscribe or HELP for help. Quiet hours: 9 PM–8 AM Eastern.</p>
    <Button onClick={save} disabled={saving || isLoading || !!error}>{saving ? 'Saving…' : 'Save preferences'}</Button>
  </section>;
}