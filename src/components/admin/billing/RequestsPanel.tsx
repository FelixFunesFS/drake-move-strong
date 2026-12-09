import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useMemberRequests, useMoveConsultation } from '@/hooks/useMemberRequests';
import { personName as name } from '@/lib/people';
import { formatStudio } from '@/lib/studioTime';
import DeletionRequests from './DeletionRequests';
import { HoldDecisionDialog, type HoldDecision } from './HoldDecisionDialog';

const day = (value: string) => formatStudio(value, { weekday: 'short', month: 'short', day: 'numeric' });
const NEXT_STATUS: Record<string, { label: string; to: string }[]> = {
  new: [{ label: 'Mark contacted', to: 'contacted' }, { label: 'Close', to: 'closed' }],
  contacted: [{ label: 'Mark scheduled', to: 'scheduled' }, { label: 'Close', to: 'closed' }],
};

/** Member requests that need a person: membership holds (approve, decline, end early), free consultation requests and account deletion requests. */
export default function RequestsPanel() {
  const [decision, setDecision] = useState<HoldDecision | null>(null);
  const requests = useMemberRequests();
  const moveConsultation = useMoveConsultation();
  const open = (hold: HoldDecision['hold'], mode: HoldDecision['mode']) => setDecision({ hold, mode });

  if (requests.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading requests" /></div>;
  if (requests.isError || !requests.data) return <p role="alert" className="text-destructive">{(requests.error as Error)?.message}</p>;
  const { holds, consultations } = requests.data;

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

      <HoldDecisionDialog decision={decision} onClose={() => setDecision(null)} />
    </div>
  );
}
