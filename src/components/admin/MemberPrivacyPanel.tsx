import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { billingRequest } from '@/lib/billingClient';
import { downloadFile } from '@/lib/download';
import { studioDateKey } from '@/lib/studioTime';

/** Admin side of a member's privacy rights: hand them a copy of their data, or delete the account when they ask in person. */
export default function MemberPrivacyPanel({ userId, memberName }: { userId: string; memberName: string }) {
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');

  async function download() {
    setBusy('download');
    const { data, error } = await supabase.rpc('export_member_data', { _user_id: userId });
    setBusy('');
    if (error) { toast.error(error.message); return; }
    downloadFile(`drake-fitness-member-data-${studioDateKey(new Date())}.json`, JSON.stringify(data, null, 2), 'application/json');
    toast.success('Member data downloaded. The download is recorded in the audit log.');
  }
  async function remove() {
    setBusy('delete');
    try {
      await billingRequest('privacy-actions', { action: 'admin_delete', userId, reason: reason.trim() });
      toast.success('Account deleted');
      navigate('/admin/members');
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'The account could not be deleted.'); }
    finally { setBusy(''); }
  }

  return (
    <Card className="shadow-card">
      <CardHeader>
        <CardTitle className="font-hero text-xl uppercase">Data &amp; privacy</CardTitle>
        <CardDescription>Give this member a copy of their data, or delete their account when they ask you to.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 sm:flex-row">
        <Button loading={busy === 'download'} loadingText="Preparing…" variant="outline" disabled={Boolean(busy)} onClick={download}><Download className="h-4 w-4" />{'Download member data'}</Button>
        <Button variant="ghost" className="text-destructive hover:text-destructive" disabled={Boolean(busy)} onClick={() => setConfirming(true)}><Trash2 className="h-4 w-4" />Delete account</Button>
      </CardContent>
      <ConfirmDialog open={confirming} onOpenChange={next => { if (!busy) setConfirming(next); }} destructive busy={busy === 'delete'} confirmDisabled={reason.trim().length < 5} title={`Delete ${memberName}?`} confirmLabel="Delete account" onConfirm={remove}
        description="This cannot be undone. Their membership and upcoming classes are cancelled (no automatic refund), they can no longer sign in, and their name, contact details, health notes and workout history are removed. Payment records, class credit history and their signed waiver are kept without their contact details.">
        <Textarea aria-label="Reason" rows={2} maxLength={500} placeholder="Reason, for the audit log (required)" value={reason} onChange={event => setReason(event.target.value)} />
      </ConfirmDialog>
    </Card>
  );
}
