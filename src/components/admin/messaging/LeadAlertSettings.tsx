import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

function RecipientForm({ to, cc }: { to: string; cc: string }) {
  const [recipient, setRecipient] = useState(to);
  const [copy, setCopy] = useState(cc);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('ops_settings').update({ lead_alert_email: recipient.trim(), lead_alert_cc: copy.trim() }).eq('id', 1);
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Lead email recipients saved'); void client.invalidateQueries({ queryKey: ['lead-alert-settings'] }); },
    onError: () => toast.error('Recipients could not be saved. Check the email addresses and try again.'),
  });
  return <form className="grid gap-3 sm:grid-cols-2" onSubmit={event => { event.preventDefault(); if (!save.isPending) save.mutate(); }}>
    <div className="space-y-1.5"><Label htmlFor="lead-alert-to">Send new inquiries to</Label><Input id="lead-alert-to" type="email" required value={recipient} onChange={event => setRecipient(event.target.value)} /></div>
    <div className="space-y-1.5"><Label htmlFor="lead-alert-cc">Copy to (optional)</Label><Input id="lead-alert-cc" type="email" value={copy} onChange={event => setCopy(event.target.value)} /></div>
    <Button type="submit" variant="outline" loading={save.isPending} loadingText="Saving…" className="justify-self-start">Save recipients</Button>
  </form>;
}

export default function LeadAlertSettings() {
  const settings = useQuery({ queryKey: ['lead-alert-settings'], queryFn: async () => {
    const { data, error } = await supabase.from('ops_settings').select('lead_alert_email,lead_alert_cc').eq('id', 1).single();
    if (error) throw error; return data;
  } });
  return <section className="space-y-3 border-b pb-5">
    <h2 className="font-heading text-lg font-semibold">Website & chat inquiries</h2>
    {settings.isError ? <div role="alert"><p>Lead email settings could not be loaded.</p><Button variant="outline" onClick={() => settings.refetch()}>Try again</Button></div>
      : settings.data ? <RecipientForm key={`${settings.data.lead_alert_email}:${settings.data.lead_alert_cc}`} to={settings.data.lead_alert_email} cc={settings.data.lead_alert_cc} /> : <p role="status">Loading recipients…</p>}
  </section>;
}