import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';
import DeletionRequests from './DeletionRequests';

interface Person { first_name: string | null; last_name: string | null; email: string }
interface Hold { id: string; user_id: string; weeks: number; reason: string; status: string; environment: string; starts_at: string | null; ends_at: string | null; created_at: string; profiles: Person | null; memberships: { billing_period_end: string | null } | null }
interface Consultation { id: string; user_id: string; goals: string; availability: string | null; status: string; admin_notes: string | null; created_at: string; profiles: Person | null }
type Decision = { hold: Hold; mode: 'approve' | 'decline' | 'end' };

const day = (value: string) => formatStudio(value, { weekday: 'short', month: 'short', day: 'numeric' });
const name = (person: Person | null) => `${person?.first_name ?? ''} ${person?.last_name ?? ''}`.trim() || person?.email || 'Member';
const NEXT_STATUS: Record<string, { label: string; to: string }[]> = {
  new: [{ label: 'Mark contacted', to: 'contacted' }, { label: 'Close', to: 'closed' }],
  contacted: [{ label: 'Mark scheduled', to: 'scheduled' }, { label: 'Close', to: 'closed' }],
};

/** Member requests that need a person: membership holds (approve, decline, end early), free consultation requests and account deletion requests. */
export default function RequestsPanel() {
  const queryClient = useQueryClient();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [weeks, setWeeks] = useState('4');
  const [note, setNote] = useState('');
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-requests'] });

  const requests = useQuery({
    queryKey: ['admin-requests'],
    queryFn: async () => {
      const [holds, consultations] = await Promise.all([
        supabase.from('membership_holds').select('id,user_id,weeks,reason,status,environment,starts_at,ends_at,created_at,profiles(first_name,last_name,email),memberships(billing_period_end)').in('status', ['requested', 'approved']).order('created_at', { ascending: false }).limit(100),
        supabase.from('consultation_requests').select('id,user_id,goals,availability,status,admin_notes,created_at,profiles(first_name,last_name,email)').in('status', ['new', 'contacted']).order('created_at', { ascending: false }).limit(100),
      ]);
      if (holds.error) throw holds.error;
      if (consultations.error) throw consultations.error;
      const now = Date.now();
      return {
        holds: ((holds.data ?? []) as unknown as Hold[]).filter(row => row.status === 'requested' || (row.ends_at && new Date(row.ends_at).getTime() > now)),
        consultations: (consultations.data ?? []) as unknown as Consultation[],
      };
    },
  });
  const decide = useMutation({
    mutationFn: async ({ hold, mode }: Decision) => {
      if (mode === 'end') return billingRequest<{ billing: string }>('billing-actions', { action: 'end_hold', holdId: hold.id, note: note.trim() || undefined }).then(result => result.billing === 'resume_now' ? 'Hold ended. The member was billed for a new cycle today.' : 'Hold cancelled. Billing continues on the original date.');
      const count = Number(weeks);
      if (mode === 'approve' && (!Number.isInteger(count) || count < 1 || count > 12)) throw new Error('A hold lasts 1 to 12 weeks.');
      await billingRequest('billing-actions', { action: 'decide_hold', holdId: hold.id, approve: mode === 'approve', weeks: mode === 'approve' ? count : undefined, note: note.trim() || undefined });
      return mode === 'approve' ? 'Hold approved. The member has been emailed.' : 'Hold declined. The member has been emailed.';
    },
    onSuccess: message => { toast.success(message); setDecision(null); setNote(''); void refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const moveConsultation = useMutation({
    mutationFn: async ({ id, to }: { id: string; to: string }) => { const { error } = await supabase.from('consultation_requests').update({ status: to }).eq('id', id); if (error) throw error; },
    onSuccess: () => { toast.success('Request updated'); void refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const open = (hold: Hold, mode: Decision['mode']) => { setWeeks(String(hold.weeks)); setNote(''); setDecision({ hold, mode }); };

  if (requests.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading requests" /></div>;
  if (requests.isError || !requests.data) return <p role="alert" className="text-destructive">{(requests.error as Error)?.message}</p>;
  const { holds, consultations } = requests.data;
  const paidThrough = decision?.hold.memberships?.billing_period_end;
  const previewEnd = paidThrough && Number(weeks) > 0 ? new Date(new Date(paidThrough).getTime() + Number(weeks) * 7 * 86_400_000).toISOString() : null;

  return (
    <div className="grid gap-8 xl:grid-cols-2">
      <section className="space-y-3">
        <h2 className="font-hero text-xl uppercase">Membership holds ({holds.length})</h2>
        {holds.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No hold requests or scheduled holds.</p> : (
          <ul className="divide-y rounded-xl border bg-card">
            {holds.map(hold => (
              <li key={hold.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/admin/members/${hold.user_id}`} className="font-medium underline-offset-4 hover:underline">{name(hold.profiles)}</Link>
                  <Badge variant={hold.status === 'requested' ? 'default' : 'secondary'}>{hold.status === 'requested' ? 'Needs a decision' : 'Approved'}</Badge>
                  {hold.environment === 'sandbox' && <Badge variant="outline">Test</Badge>}
                </div>
                <p className="text-sm text-muted-foreground">{hold.status === 'requested'
                  ? `Asked ${day(hold.created_at)} for ${hold.weeks} week${hold.weeks === 1 ? '' : 's'}${hold.memberships?.billing_period_end ? `, starting ${day(hold.memberships.billing_period_end)}` : ''}.`
                  : `${day(hold.starts_at!)} to ${day(hold.ends_at!)} (${hold.weeks} week${hold.weeks === 1 ? '' : 's'}).`}</p>
                <p className="text-sm">“{hold.reason}”</p>
                <div className="flex flex-wrap gap-2">
                  {hold.status === 'requested'
                    ? <><Button size="sm" onClick={() => open(hold, 'approve')}>Approve</Button><Button size="sm" variant="outline" onClick={() => open(hold, 'decline')}>Decline</Button></>
                    : <Button size="sm" variant="outline" onClick={() => open(hold, 'end')}>End hold early</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-hero text-xl uppercase">Consultation requests ({consultations.length})</h2>
        {consultations.length === 0 ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No open requests for a free mobility consultation.</p> : (
          <ul className="divide-y rounded-xl border bg-card">
            {consultations.map(item => (
              <li key={item.id} className="space-y-2 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/admin/members/${item.user_id}`} className="font-medium underline-offset-4 hover:underline">{name(item.profiles)}</Link>
                  <Badge variant={item.status === 'new' ? 'default' : 'secondary'}>{item.status === 'new' ? 'New' : 'Contacted'}</Badge>
                  <span className="text-sm text-muted-foreground">{day(item.created_at)}</span>
                </div>
                <p className="text-sm">{item.goals}</p>
                <p className="text-sm text-muted-foreground">Available: {item.availability || 'not given'} · <a className="underline underline-offset-4" href={`mailto:${item.profiles?.email ?? ''}`}>{item.profiles?.email}</a></p>
                <div className="flex flex-wrap gap-2">{(NEXT_STATUS[item.status] ?? []).map(step => <Button loading={moveConsultation.isPending && moveConsultation.variables?.id === item.id && moveConsultation.variables?.to === step.to} loadingText="Updating…" key={step.to} size="sm" variant={step.to === 'closed' ? 'ghost' : 'outline'} disabled={moveConsultation.isPending} onClick={() => moveConsultation.mutate({ id: item.id, to: step.to })}>{step.label}</Button>)}</div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <DeletionRequests />

      <Dialog open={Boolean(decision)} onOpenChange={next => { if (!next && !decide.isPending) setDecision(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{decision?.mode === 'approve' ? 'Approve hold' : decision?.mode === 'decline' ? 'Decline hold' : 'End hold early'}</DialogTitle>
            <DialogDescription>
              {decision?.mode === 'approve' && 'Billing pauses from the end of the paid cycle until the hold ends, then renews automatically. The member cannot book classes inside the hold.'}
              {decision?.mode === 'decline' && 'The membership continues as normal and the member is emailed.'}
              {decision?.mode === 'end' && (decision.hold.starts_at && new Date(decision.hold.starts_at).getTime() > Date.now() ? 'The hold has not started yet, so billing simply continues on the original renewal date.' : 'The member is charged for a new 4-week cycle today and can book again right away.')}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {decision?.mode === 'approve' && (
              <div className="space-y-1.5">
                <Label htmlFor="hold-decision-weeks">Weeks (1–12)</Label>
                <Input id="hold-decision-weeks" type="number" min={1} max={12} value={weeks} onChange={event => setWeeks(event.target.value)} className="w-28" />
                {paidThrough && previewEnd && <p className="text-sm text-muted-foreground">On hold {day(paidThrough)} to {day(previewEnd)}.</p>}
              </div>
            )}
            <div className="space-y-1.5"><Label htmlFor="hold-decision-note">Note to the member (optional)</Label><Textarea id="hold-decision-note" rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" disabled={decide.isPending} onClick={() => setDecision(null)}>Cancel</Button>
            <Button loading={decide.isPending} loadingText="Saving…" variant={decision?.mode === 'approve' ? 'default' : 'destructive'} disabled={decide.isPending} onClick={() => decision && decide.mutate(decision)}>{decision?.mode === 'approve' ? 'Approve hold' : decision?.mode === 'decline' ? 'Decline request' : 'End hold'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
