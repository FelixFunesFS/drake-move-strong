import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { billingRequest } from '@/lib/billingClient';
import { downloadFile } from '@/lib/download';
import { formatStudio, studioDateKey } from '@/lib/studioTime';

interface AccountRequest { id: string; status: string; decision_note: string | null; created_at: string; decided_at: string | null }
const day = (value: string) => formatStudio(value, { month: 'long', day: 'numeric', year: 'numeric' });

/** A member's own data: download a copy, or ask for the account to be deleted (and change their mind until it is done). */
export default function PrivacyCard({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const latest = useQuery({
    queryKey: ['account-requests', userId],
    queryFn: async () => {
      const { data, error } = await supabase.from('account_requests').select('id,status,decision_note,created_at,decided_at').eq('user_id', userId).eq('kind', 'deletion').order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data as AccountRequest | null;
    },
  });
  const request = latest.data;
  const open = request?.status === 'requested';
  const recentlyDeclined = request?.status === 'declined' && request.decided_at && Date.now() - new Date(request.decided_at).getTime() < 30 * 86_400_000;

  async function run(key: string, work: () => Promise<void>) {
    setBusy(key);
    try { await work(); } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'That did not work. Please try again.'); }
    finally { setBusy(''); }
  }
  const download = () => run('download', async () => {
    const { data, error } = await supabase.rpc('export_member_data');
    if (error) throw error;
    downloadFile(`drake-fitness-my-data-${studioDateKey(new Date())}.json`, JSON.stringify(data, null, 2), 'application/json');
    toast.success('Your data was downloaded');
  });
  const requestDeletion = () => run('request', async () => {
    await billingRequest('privacy-actions', { action: 'request_deletion', reason: reason.trim() || undefined });
    setConfirming(false); setReason('');
    toast.success('Deletion requested. We emailed you a confirmation.');
    await queryClient.invalidateQueries({ queryKey: ['account-requests', userId] });
  });
  const keepAccount = () => run('keep', async () => {
    const { error } = await supabase.rpc('cancel_account_deletion');
    if (error) throw error;
    toast.success('Your account stays as it is');
    await queryClient.invalidateQueries({ queryKey: ['account-requests', userId] });
  });

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-hero text-xl uppercase"><ShieldCheck className="h-5 w-5 text-primary" />Your data</CardTitle>
        <CardDescription>Download a copy of everything we hold about you, or ask us to delete your account.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {latest.error && <p role="alert" className="text-sm text-destructive">{(latest.error as Error).message}</p>}
        {open && request && (
          <div role="status" className="space-y-3 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
            <p><strong>Deletion requested on {day(request.created_at)}.</strong> We will complete it within 30 days. Until then you can keep using your account, or change your mind.</p>
            <Button variant="outline" disabled={Boolean(busy)} onClick={keepAccount}>{busy === 'keep' ? 'Saving…' : 'Keep my account'}</Button>
          </div>
        )}
        {recentlyDeclined && request && <p className="rounded-lg border p-4 text-sm">Your deletion request was not completed{request.decision_note ? `: ${request.decision_note}` : '.'} Contact the studio if you have questions.</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" className="min-h-11" disabled={Boolean(busy)} onClick={download}><Download className="h-4 w-4" />{busy === 'download' ? 'Preparing…' : 'Download my data'}</Button>
          {!open && <Button variant="ghost" className="min-h-11 text-destructive hover:text-destructive" disabled={Boolean(busy) || latest.isLoading} onClick={() => setConfirming(true)}><Trash2 className="h-4 w-4" />Delete my account</Button>}
        </div>
        <p className="text-xs text-muted-foreground">The download is a file with your profile, memberships, payments, class history, signed documents and messages we sent you.</p>
      </CardContent>
      <ConfirmDialog open={confirming} onOpenChange={next => { if (!busy) setConfirming(next); }} destructive title="Ask us to delete your account?" confirmLabel="Request deletion" busy={busy === 'request'} onConfirm={requestDeletion}
        description="We complete deletion requests within 30 days. Your membership is cancelled without a refund for unused time, upcoming classes are cancelled and unused classes are given up. Your profile, contact details, health notes and workout history are removed. Payment records and your signed waiver are kept, because we are required to keep them. You can change your mind until it is done.">
        <Textarea aria-label="Reason (optional)" rows={2} maxLength={500} placeholder="Reason (optional)" value={reason} onChange={event => setReason(event.target.value)} />
      </ConfirmDialog>
    </Card>
  );
}
