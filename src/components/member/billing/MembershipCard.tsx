import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeftRight, CalendarClock, ExternalLink, PauseCircle, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { useMemberBilling } from '@/hooks/useMemberBilling';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';
import type { StripeEnv } from '@/lib/stripe';
import HoldDialog from './HoldDialog';
import PlanChangeDialog from './PlanChangeDialog';

type Membership = Tables<'memberships'> & { membership_plans: Tables<'membership_plans'> | null };
interface Props { membership: Membership | null | undefined; extras: NonNullable<ReturnType<typeof useMemberBilling>['data']>; environment: StripeEnv; busy: string; onPortal: () => void; /** Set while plan changes and holds are not available yet, with the reason to show. */ changesLockedNote?: string | null }

const STATUS: Record<string, { label: string; tone: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  active: { label: 'Active', tone: 'default' }, past_due: { label: 'Payment needed', tone: 'destructive' }, pending: { label: 'Pending', tone: 'secondary' },
  paused: { label: 'On hold', tone: 'secondary' }, cancelled: { label: 'Cancelled', tone: 'outline' }, expired: { label: 'Ended', tone: 'outline' },
};
const day = (value: string) => formatStudio(value, { weekday: 'short', month: 'short', day: 'numeric' });

/** The member's plan, class credits by pool, and the changes they can make themselves. */
export default function MembershipCard({ membership, extras, environment, busy, onPortal, changesLockedNote = null }: Props) {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<'plan' | 'hold' | null>(null);
  const [working, setWorking] = useState('');
  const plan = membership?.membership_plans ?? null;
  const live = membership && ['active', 'past_due', 'pending', 'paused'].includes(membership.status ?? '');
  const recurring = Boolean(live && plan?.billing_interval === 'four_week' && membership?.stripe_subscription_id);
  const unlimited = Boolean(live && plan?.unlimited_classes && ['active', 'past_due'].includes(membership?.status ?? ''));
  const { wallet, hold } = extras;
  const pendingPlan = membership?.pending_plan_id ? extras.plans.find(item => item.id === membership.pending_plan_id) : null;
  const otherPlan = recurring ? extras.plans.find(item => item.id !== membership!.plan_id) : null;
  const holdActive = hold?.status === 'approved' && hold.starts_at && new Date(hold.starts_at).getTime() <= Date.now();
  const canChange = recurring && membership!.status === 'active' && !membership!.cancel_at_period_end && !hold && !pendingPlan && !changesLockedNote;
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['billing'] });

  async function run(key: string, work: () => Promise<unknown>, done: string) {
    setWorking(key);
    try { await work(); toast.success(done); await refresh(); }
    catch (cause) { toast.error(cause instanceof Error ? cause.message : 'That did not work. Please try again.'); }
    finally { setWorking(''); }
  }
  if (!live && wallet.packs.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-2xl border bg-card text-foreground shadow-card" aria-labelledby="membership-heading">
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{live ? 'Your membership' : 'Your classes'}</p>
          <h2 id="membership-heading" className="mt-1 font-heading text-2xl font-semibold">{live ? plan?.name : 'Class pack'}</h2>
          {live && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <Badge variant={STATUS[membership!.status ?? '']?.tone ?? 'outline'}>{holdActive ? 'On hold' : STATUS[membership!.status ?? '']?.label ?? membership!.status}</Badge>
              {membership!.billing_period_end && <span className="flex items-center gap-1.5"><CalendarClock className="h-4 w-4" />{membership!.cancel_at_period_end ? 'Ends' : hold?.status === 'approved' ? 'Billing resumes' : recurring ? 'Renews' : 'Valid until'} {day(hold?.status === 'approved' && hold.ends_at ? hold.ends_at : membership!.billing_period_end)}</span>}
            </div>
          )}
        </div>
        <div className="shrink-0 rounded-xl bg-muted px-5 py-3 sm:text-right">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Classes available</p>
          <p className="font-hero text-4xl leading-tight">{unlimited ? 'Unlimited' : wallet.total}</p>
          {!unlimited && wallet.packs.length > 0 && live && <p className="text-xs text-muted-foreground">{wallet.membership} from membership · {wallet.total - wallet.membership} from packs</p>}
        </div>
      </div>

      {wallet.packs.length > 0 && (
        <ul className="divide-y border-t">
          {wallet.packs.map(pack => (
            <li key={pack.id} className="flex items-center gap-3 px-5 py-3 text-sm sm:px-6">
              <Ticket className="h-4 w-4 shrink-0 text-primary" />
              <span className="flex-1 font-medium">{pack.name}</span>
              <span className="text-right text-muted-foreground">{pack.remaining} of {pack.total} left · use by {day(pack.expires_at)}</span>
            </li>
          ))}
        </ul>
      )}

      {membership?.status === 'past_due' && <p role="alert" className="border-t bg-destructive/10 px-5 py-3 text-sm text-destructive sm:px-6">A payment needs attention. Update your payment method to keep your membership and bookings.</p>}
      {hold?.status === 'requested' && (
        <div className="flex flex-col gap-3 border-t bg-accent/15 px-5 py-4 text-sm sm:flex-row sm:items-center sm:px-6">
          <p className="flex-1"><strong>Hold requested</strong> for {hold.weeks} week{hold.weeks === 1 ? '' : 's'}. We will email you once it is reviewed.</p>
          <Button size="sm" variant="outline" disabled={Boolean(working)} loading={working === 'withdraw'} loadingText="Withdrawing…" onClick={() => run('withdraw', async () => { const { error } = await supabase.rpc('cancel_hold_request', { _hold_id: hold.id }); if (error) throw error; }, 'Hold request withdrawn')}>Withdraw request</Button>
        </div>
      )}
      {hold?.status === 'approved' && hold.starts_at && hold.ends_at && (
        <p className="flex items-start gap-2 border-t bg-accent/15 px-5 py-4 text-sm sm:px-6"><PauseCircle className="mt-0.5 h-4 w-4 shrink-0" /><span><strong>{holdActive ? 'On hold' : 'Hold scheduled'}</strong> from {day(hold.starts_at)} to {day(hold.ends_at)}. Billing and booking pause during the hold. To come back sooner, contact the studio.</span></p>
      )}
      {!hold && extras.lastDecidedHold && Date.now() - new Date(extras.lastDecidedHold.created_at).getTime() < 14 * 86_400_000 && (
        <p className="border-t px-5 py-3 text-sm text-muted-foreground sm:px-6">Your recent hold request was not approved{extras.lastDecidedHold.decision_note ? `: ${extras.lastDecidedHold.decision_note}` : '.'}</p>
      )}
      {pendingPlan && membership?.pending_change_at && (
        <div className="flex flex-col gap-3 border-t bg-accent/15 px-5 py-4 text-sm sm:flex-row sm:items-center sm:px-6">
          <p className="flex-1"><strong>Changing to {pendingPlan.name}</strong> on {day(membership.pending_change_at)}. You keep {plan?.name} until then.</p>
          <Button size="sm" variant="outline" disabled={Boolean(working)} loading={working === 'keep'} loadingText="Saving…" onClick={() => run('keep', () => billingRequest('billing-actions', { action: 'cancel_plan_change', environment }), `You are staying on ${plan?.name}`)}>{`Keep ${plan?.name}`}</Button>
        </div>
      )}

      {recurring && changesLockedNote && <p className="border-t px-5 py-3 text-sm text-muted-foreground sm:px-6">{changesLockedNote}</p>}
      {recurring && (
        <div className="flex flex-col gap-2 border-t p-5 sm:flex-row sm:flex-wrap sm:px-6">
          {membership?.stripe_customer_id && <Button variant="outline" disabled={Boolean(busy)} loading={busy === 'portal'} loadingText="Opening…" onClick={onPortal}><ExternalLink className="h-4 w-4" />Manage payments & cancellation</Button>}
          {canChange && otherPlan && <Button variant="outline" onClick={() => setDialog('plan')}><ArrowLeftRight className="h-4 w-4" />Switch to {otherPlan.name}</Button>}
          {canChange && <Button variant="ghost" onClick={() => setDialog('hold')}><PauseCircle className="h-4 w-4" />Request a hold</Button>}
        </div>
      )}

      {otherPlan?.billing_price_key && (
        <PlanChangeDialog open={dialog === 'plan'} onOpenChange={open => setDialog(open ? 'plan' : null)} environment={environment} currentName={plan?.name ?? 'your plan'}
          target={{ key: otherPlan.billing_price_key, name: otherPlan.name, perks: otherPlan.unlimited_classes ? 'The new plan includes unlimited classes every 4 weeks.' : `The new plan includes ${otherPlan.class_credits ?? 8} classes every 4 weeks.` }} />
      )}
      <HoldDialog open={dialog === 'hold'} onOpenChange={open => setDialog(open ? 'hold' : null)} environment={environment} paidThrough={membership?.billing_period_end ?? null} />
    </section>
  );
}
