import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Loader2, Mail, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Stat, StatGrid } from '@/components/admin/reports/shared';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { supabase } from '@/integrations/supabase/client';
import { downloadCsv } from '@/lib/reportingMetrics';
import { formatStudio } from '@/lib/studioTime';

interface Row {
  id: string; email: string; first_name: string | null; last_name: string | null; plan_key: string | null; credits: number; next_billing_date: string | null; credits_expire_on: string | null;
  source_pass: string | null; status: 'pending' | 'invited' | 'claimed'; invited_at: string | null; invite_count: number; claimed_at: string | null; billing_started_at: string | null;
}
const FILTERS = { all: 'Everyone', pending: 'Not invited yet', invited: 'Invited, not activated', claimed: 'Activated', needs_card: 'Activated, card still needed' } as const;
type Filter = keyof typeof FILTERS;
const PLAN_NAME: Record<string, string> = { drake_foundation_four_week: 'Foundation / Gold', drake_longevity_four_week: 'Longevity / VIP Unlimited' };
const RESEND_AFTER_MS = 20 * 3_600_000;
const day = (key: string | null) => key ? formatStudio(`${key}T17:00:00Z`, { month: 'short', day: 'numeric', year: 'numeric' }) : '—';
const stamp = (value: string | null) => value ? formatStudio(value, { month: 'short', day: 'numeric' }) : '';
const name = (row: Row) => `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim();
const carries = (row: Row) => row.plan_key === 'drake_longevity_four_week' ? PLAN_NAME[row.plan_key] : row.plan_key ? `${PLAN_NAME[row.plan_key]} · ${row.credits} left` : `${row.credits} class${row.credits === 1 ? '' : 'es'}`;
const statusText = (row: Row) => row.status === 'pending' ? 'Not invited' : row.status === 'invited' ? `Invited ${stamp(row.invited_at)}` : `Activated ${stamp(row.claimed_at)}`;
const matches = (row: Row, filter: Filter) => filter === 'all' || (filter === 'needs_card' ? row.status === 'claimed' && Boolean(row.plan_key) && !row.billing_started_at : row.status === filter);

/** The queued emails go out in small batches; keep going until the queue is empty so a whole roster is invited in one go. */
async function deliverQueued() {
  for (let round = 0; round < 15; round++) {
    const { data, error } = await supabase.functions.invoke('process-messaging-outbox', { body: { action: 'process' } });
    if (error) throw error;
    if (!(data as { claimed?: number } | null)?.claimed) return;
  }
}

/** Everyone imported from PunchPass: who has been invited, who has activated, and who still needs to add a card. */
export function ImportedMembersPanel({ environment }: { environment: 'sandbox' | 'live' }) {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const filter: Filter = (params.get('show') ?? '') in FILTERS ? params.get('show') as Filter : 'all';
  const [confirm, setConfirm] = useState<{ kind: 'invite_all' } | { kind: 'remove'; row: Row } | null>(null);
  const [busy, setBusy] = useState('');
  const query = useQuery({
    queryKey: ['member-imports', environment],
    queryFn: async () => {
      const { data, error } = await supabase.from('member_imports')
        .select('id,email,first_name,last_name,plan_key,credits,next_billing_date,credits_expire_on,source_pass,status,invited_at,invite_count,claimed_at,billing_started_at')
        .eq('environment', environment).order('created_at', { ascending: false }).limit(1000);
      if (error) throw error;
      return data as Row[];
    },
  });
  const all = query.data ?? [];
  const rows = all.filter(row => matches(row, filter));
  const pending = all.filter(row => row.status === 'pending').length;
  const plans = all.filter(row => row.plan_key);
  const canResend = (row: Row) => row.status !== 'claimed' && (!row.invited_at || Date.now() - new Date(row.invited_at).getTime() > RESEND_AFTER_MS);

  async function invite(ids: string[] | null) {
    setBusy(ids ? ids[0] : 'all');
    try {
      const { data, error } = await supabase.rpc('admin_queue_import_invites', ids ? { _environment: environment, _ids: ids } : { _environment: environment });
      if (error) throw error;
      const count = Number(data) || 0;
      if (count === 0) { toast.info('Nobody to invite right now. An invite can be sent again 20 hours after the last one.'); return; }
      await deliverQueued();
      toast.success(`${count} activation invite${count === 1 ? '' : 's'} sent`);
    } catch (cause) { toast.error(cause instanceof Error ? cause.message : 'The invites could not be sent.'); }
    finally { setBusy(''); setConfirm(null); await queryClient.invalidateQueries({ queryKey: ['member-imports'] }); }
  }
  async function remove(row: Row) {
    setBusy(row.id);
    const { error } = await supabase.rpc('admin_remove_member_import', { _id: row.id });
    setBusy(''); setConfirm(null);
    if (error) { toast.error(error.message); return; }
    toast.success(`${row.email} removed from the list`);
    await queryClient.invalidateQueries({ queryKey: ['member-imports'] });
    await queryClient.invalidateQueries({ queryKey: ['admin-cutover-readiness'] });
  }

  if (query.isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading imported members" /></div>;
  if (query.error) return <p role="alert" className="rounded-xl border border-destructive p-4 text-destructive">{(query.error as Error).message}</p>;
  if (all.length === 0) return <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">Nobody has been imported{environment === 'sandbox' ? ' in test mode' : ''} yet. Start in the Import members tab.</p>;

  return (
    <div className="space-y-6">
      <StatGrid>
        <Stat label="Imported" value={all.length} hint={`${plans.length} membership${plans.length === 1 ? '' : 's'} · ${all.length - plans.length} class pack${all.length - plans.length === 1 ? '' : 's'}`} />
        <Stat label="Not invited yet" value={pending} tone={pending ? 'warn' : undefined} />
        <Stat label="Activated" value={all.filter(row => row.status === 'claimed').length} hint={`${all.filter(row => row.status === 'invited').length} invited and waiting`} />
        <Stat label="Card on file" value={`${plans.filter(row => row.billing_started_at).length} of ${plans.length}`} hint="Memberships ready to renew here" />
      </StatGrid>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5 sm:w-72">
          <Label htmlFor="import-filter">Show</Label>
          <Select value={filter} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); if (value === 'all') next.delete('show'); else next.set('show', value); return next; })}>
            <SelectTrigger id="import-filter"><SelectValue /></SelectTrigger>
            <SelectContent>{(Object.keys(FILTERS) as Filter[]).map(key => <SelectItem key={key} value={key}>{FILTERS[key]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={rows.length === 0} onClick={() => downloadCsv('drake-fitness-imported-members.csv', ['Name', 'Email', 'PunchPass pass', 'Carries over', 'First charge', 'Classes good through', 'Status', 'Card on file'],
            rows.map(row => [name(row), row.email, row.source_pass, carries(row), row.next_billing_date, row.credits_expire_on ?? (row.plan_key ? row.next_billing_date : ''), statusText(row), row.plan_key ? (row.billing_started_at ? 'Yes' : 'No') : '']))}>
            <Download className="h-4 w-4" />Export CSV
          </Button>
          <Button disabled={pending === 0 || Boolean(busy)} onClick={() => setConfirm({ kind: 'invite_all' })}><Mail className="h-4 w-4" />{busy === 'all' ? 'Sending…' : `Invite ${pending} not yet invited`}</Button>
        </div>
      </div>
      {rows.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nobody matches this filter.</p> : (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Member</TableHead><TableHead>Carries over</TableHead><TableHead>First charge / expiry</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.map(row => (
                <TableRow key={row.id}>
                  <TableCell><span className="block font-medium">{name(row) || '—'}</span><span className="block text-muted-foreground">{row.email}</span></TableCell>
                  <TableCell>{carries(row)}{row.source_pass && <span className="block text-xs text-muted-foreground">PunchPass: {row.source_pass}</span>}</TableCell>
                  <TableCell>{row.plan_key ? day(row.next_billing_date) : row.credits_expire_on ? day(row.credits_expire_on) : '6 months after activating'}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant={row.status === 'claimed' ? 'default' : row.status === 'invited' ? 'outline' : 'secondary'}>{statusText(row)}{row.invite_count > 1 && row.status === 'invited' ? ` (${row.invite_count} sent)` : ''}</Badge>
                      {row.status === 'claimed' && row.plan_key && <Badge variant={row.billing_started_at ? 'outline' : 'destructive'}>{row.billing_started_at ? 'Card on file' : 'Needs card'}</Badge>}
                    </div>
                  </TableCell>
                  <TableCell className="text-right">
                    {row.status !== 'claimed' && (
                      <div className="flex justify-end gap-1">
                        <Button loading={busy === row.id} loadingText="Sending…" variant="ghost" size="sm" disabled={!canResend(row) || Boolean(busy)} title={canResend(row) ? undefined : 'Invited in the last 20 hours'} onClick={() => invite([row.id])}><Mail className="h-4 w-4" />{busy === row.id ? 'Sending…' : row.status === 'invited' ? 'Resend' : 'Invite'}</Button>
                        <Button variant="ghost" size="icon" aria-label={`Remove ${row.email}`} disabled={Boolean(busy)} onClick={() => setConfirm({ kind: 'remove', row })}><Trash2 className="h-4 w-4" /></Button>
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <ConfirmDialog open={confirm?.kind === 'invite_all'} onOpenChange={open => { if (!open) setConfirm(null); }} title={`Email ${pending} member${pending === 1 ? '' : 's'}?`} confirmLabel="Send invites" busy={busy === 'all'} onConfirm={() => invite(null)}
        description={`Each person gets the "Activate your new member app" email with what carries over and when their first payment here is. You can edit its wording in Messaging first.${environment === 'sandbox' ? ' This is a test-mode import, but the emails are real.' : ''}`} />
      <ConfirmDialog open={confirm?.kind === 'remove'} onOpenChange={open => { if (!open) setConfirm(null); }} title="Remove from the import?" destructive confirmLabel="Remove" busy={Boolean(busy) && busy !== 'all'}
        onConfirm={() => { if (confirm?.kind === 'remove') void remove(confirm.row); }} description={confirm?.kind === 'remove' ? `${confirm.row.email} will not be matched when they sign up, and nothing carries over for them. You can import them again later.` : ''} />
    </div>
  );
}
