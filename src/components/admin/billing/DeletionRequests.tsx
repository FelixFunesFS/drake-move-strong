import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';

interface Row { id: string; user_id: string; reason: string | null; created_at: string; profiles: { first_name: string | null; last_name: string | null; email: string } | null }
const DUE_DAYS = 30;
const day = (value: string) => formatStudio(value, { weekday: 'short', month: 'short', day: 'numeric' });
const name = (row: Row) => `${row.profiles?.first_name ?? ''} ${row.profiles?.last_name ?? ''}`.trim() || row.profiles?.email || 'Member';

/** Members who asked for their account to be deleted. Completing a request cannot be undone. */
export default function DeletionRequests() {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ row: Row; mode: 'complete' | 'decline' } | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const requests = useQuery({
    queryKey: ['admin-requests', 'deletion'],
    queryFn: async () => {
      const { data, error } = await supabase.from('account_requests').select('id,user_id,reason,created_at,profiles!account_requests_user_id_fkey(first_name,last_name,email)').eq('kind', 'deletion').eq('status', 'requested').order('created_at').limit(100);
      if (error) throw error;
      return data as unknown as Row[];
    },
  });
  async function decide() {
    if (!dialog) return;
    setBusy(true);
    try {
      if (dialog.mode === 'complete') {
        const result = await billingRequest<{ bookingsCancelled?: number }>('privacy-actions', { action: 'process_deletion', requestId: dialog.row.id });
        toast.success(`Account deleted${result.bookingsCancelled ? ` and ${result.bookingsCancelled} upcoming class${result.bookingsCancelled === 1 ? '' : 'es'} cancelled` : ''}`);
      } else {
        await billingRequest('privacy-actions', { action: 'decline_deletion', requestId: dialog.row.id, note: note.trim() });
        toast.success('Request declined. The member has been emailed your note.');
      }
      setDialog(null); setNote('');
      await queryClient.invalidateQueries({ queryKey: ['admin-requests'] });
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'That did not work. Please try again.'); }
    finally { setBusy(false); }
  }
  const rows = requests.data ?? [];
  const dueOn = (row: Row) => new Date(new Date(row.created_at).getTime() + DUE_DAYS * 86_400_000).toISOString();

  return (
    <section className="space-y-3 xl:col-span-2">
      <h2 className="font-hero text-xl uppercase">Account deletion requests ({rows.length})</h2>
      {requests.error ? <p role="alert" className="text-destructive">{(requests.error as Error).message}</p>
        : rows.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No one has asked for their account to be deleted.</p> : (
          <ul className="divide-y rounded-xl border bg-card">
            {rows.map(row => (
              <li key={row.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/admin/members/${row.user_id}`} className="font-medium underline-offset-4 hover:underline">{name(row)}</Link>
                  <Badge variant={new Date(dueOn(row)).getTime() - Date.now() < 7 * 86_400_000 ? 'destructive' : 'default'}>Complete by {day(dueOn(row))}</Badge>
                </div>
                <p className="text-sm text-muted-foreground">Asked {day(row.created_at)} · {row.profiles?.email}</p>
                {row.reason && <p className="text-sm">“{row.reason}”</p>}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="destructive" onClick={() => { setNote(''); setDialog({ row, mode: 'complete' }); }}>Delete account</Button>
                  <Button size="sm" variant="outline" onClick={() => { setNote(''); setDialog({ row, mode: 'decline' }); }}>Decline</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      <ConfirmDialog open={dialog?.mode === 'complete'} onOpenChange={next => { if (!next && !busy) setDialog(null); }} destructive busy={busy} title={`Delete ${dialog ? name(dialog.row) : 'this account'}?`} confirmLabel="Delete account" onConfirm={decide}
        description="This cannot be undone. Their membership and upcoming classes are cancelled (no automatic refund), they can no longer sign in, and their name, contact details, health notes and workout history are removed. Payment records, class credit history and their signed waiver are kept without their contact details." />
      <ConfirmDialog open={dialog?.mode === 'decline'} onOpenChange={next => { if (!next && !busy) setDialog(null); }} busy={busy} confirmDisabled={note.trim().length < 5} title="Decline this request?" confirmLabel="Decline and email member" onConfirm={decide}
        description="The member keeps their account and is emailed your note, so say why and what happens next.">
        <Textarea aria-label="Note to the member" rows={3} maxLength={500} placeholder="Note to the member (required)" value={note} onChange={event => setNote(event.target.value)} />
      </ConfirmDialog>
    </section>
  );
}
