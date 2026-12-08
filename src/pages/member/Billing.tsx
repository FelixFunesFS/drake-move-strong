import { useEffect, useState, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from '@stripe/react-stripe-js';
import { AlertTriangle, ArrowLeft, CheckCircle, Loader2 } from 'lucide-react';
import { BillingHistory } from '@/components/member/BillingHistory';
import CommunicationPreferences from '@/components/member/CommunicationPreferences';
import ConsultationCard from '@/components/member/billing/ConsultationCard';
import MembershipCard from '@/components/member/billing/MembershipCard';
import PolicyConsent from '@/components/member/billing/PolicyConsent';
import PurchaseOptions from '@/components/member/billing/PurchaseOptions';
import TransferCard from '@/components/member/billing/TransferCard';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useBillingData } from '@/hooks/useBillingData';
import { useMemberBilling, usd } from '@/hooks/useMemberBilling';
import { transferNeedsCard, useMemberTransfer } from '@/hooks/useMemberTransfer';
import { billingRequest } from '@/lib/billingClient';
import { getStripe } from '@/lib/stripe';
import { studioDateKey } from '@/lib/studioTime';

const CHECKOUT_CONFLICT = 'A different checkout is already open. Close that checkout first.';

export default function Billing() {
  const { user } = useAuth();
  const { data, environment, configurationError, error, isLoading, refetch } = useBillingData(user?.id);
  const extras = useMemberBilling(user?.id);
  const transfer = useMemberTransfer(user?.id);
  const [params, setParams] = useSearchParams();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const actionPending = useRef(false);
  const [activeView, setActiveView] = useState('plan');
  const [failure, setFailure] = useState('');
  const [result, setResult] = useState('');
  const sessionId = params.get('session_id');

  useEffect(() => {
    if (!sessionId || !environment) return;
    let cancelled = false;
    billingRequest<{ status: string; paymentStatus: string; amountTotal: number | null }>('billing-session', { sessionId, environment })
      .then(async session => {
        if (cancelled) return;
        setResult(session.status !== 'complete' ? 'Checkout has not completed.' : session.paymentStatus === 'unpaid' ? 'Payment submitted; awaiting confirmation.'
          : session.amountTotal === 0 || session.paymentStatus === 'no_payment_required' ? 'All set. Nothing was charged today. Your account is updating and will show here in a moment.' : 'Payment complete. Your classes are updating and will show here in a moment.');
        await Promise.all([refetch(), extras.refetch(), transfer.refetch()]);
      }).catch((cause: Error) => { if (!cancelled) setFailure(cause.message); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, environment]);

  async function checkout(priceId: string) {
    if (!environment || actionPending.current) return;
    actionPending.current = true;
    setBusy(priceId); setFailure(''); setResult(''); setParams({});
    try {
      const response = await billingRequest<{ clientSecret: string }>('create-checkout', { priceId, environment });
      setClientSecret(response.clientSecret);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (cause) { setFailure(cause instanceof Error ? cause.message : 'Checkout unavailable'); }
    finally { actionPending.current = false; setBusy(''); }
  }
  async function close() {
    if (!environment || actionPending.current) return;
    actionPending.current = true;
    setBusy('close');
    try { await billingRequest('billing-session', { environment, action: 'close' }); setClientSecret(null); setFailure(''); setResult('Unfinished checkout closed. You can choose again.'); }
    catch (cause) { setFailure(cause instanceof Error ? cause.message : 'Could not close checkout'); }
    finally { actionPending.current = false; setBusy(''); }
  }
  async function portal() {
    if (!environment || actionPending.current) return;
    actionPending.current = true;
    const tab = window.open('about:blank', '_blank');
    setBusy('portal'); setFailure('');
    try {
      const response = await billingRequest<{ url: string }>('customer-portal', { environment });
      if (tab) { tab.opener = null; tab.location.href = response.url; }
      else setFailure('Allow pop-ups to open your billing account.');
    } catch (cause) { tab?.close(); setFailure(cause instanceof Error ? cause.message : 'Billing account unavailable'); }
    finally { actionPending.current = false; setBusy(''); }
  }

  const membership = data?.membership;
  const plan = membership?.membership_plans;
  const inGoodStanding = ['active', 'pending', 'past_due', 'paused'].includes(membership?.status ?? '');
  const subscribed = Boolean(membership?.stripe_subscription_id && inGoodStanding);
  const unlimited = Boolean(subscribed && plan?.unlimited_classes);
  const message = failure || error?.message || extras.error?.message || '';
  const needsPolicy = Boolean(extras.data?.policy && !extras.data.policyAcceptedAt);
  // A member carried over from PunchPass continues their plan instead of choosing a new-member offer.
  const transferPlan = extras.data?.plans.find(option => option.billing_price_key === transfer.data?.plan_key);
  const needsCard = Boolean(transferNeedsCard(transfer.data) && !subscribed && transferPlan);
  // Until the first payment here, the current period still ends on the PunchPass renewal date.
  const awaitingFirstPayment = Boolean(subscribed && transfer.data?.billing_started_at && transfer.data.next_billing_date && membership?.billing_period_end && studioDateKey(membership.billing_period_end) <= transfer.data.next_billing_date);
  const blockedReason = needsPolicy ? 'Tick the box above to accept the studio policies, then choose an option.' : error ? 'Purchases are unavailable until your membership details load.' : null;

  return (
    <>
      <SEO title="Membership & Billing | Drake Fitness" description="Manage your Drake Fitness membership, credits and payment history." />

        <div className="space-y-5">
          <header>
            <h1 className="font-hero text-3xl uppercase">Membership & Billing</h1>
            <p className="mt-2 text-muted-foreground">Your plan, class credits, payments and message settings.</p>
          </header>
          {environment === 'sandbox' && <div role="status" className="rounded-lg border border-focal-strong/40 bg-accent/15 px-4 py-3 text-sm font-medium text-foreground">Test payments only. No real money will be charged.</div>}
          {configurationError && <p role="alert" className="text-destructive">{configurationError}</p>}
          {message && (
            <div role="alert" className="rounded-lg border border-destructive p-4 text-destructive">
              <p>{message}</p>
              {message === CHECKOUT_CONFLICT
                ? <Button variant="outline" disabled={Boolean(busy)} onClick={close} loading={busy === 'close'} loadingText="Closing…" className="mt-3"><ArrowLeft className="h-4 w-4" />Close unfinished checkout</Button>
                : message.includes('waiver') ? <Button asChild variant="link" className="px-0"><Link to="/member/contracts">Open Contracts</Link></Button> : null}
            </div>
          )}
          {result && <p role="status" className="flex items-start gap-2 text-primary"><CheckCircle className="h-5 w-5 shrink-0" />{result}</p>}
          {(isLoading || extras.isLoading) && <Loader2 aria-label="Loading membership" className="h-6 w-6 animate-spin" />}

          {extras.data && extras.data.balanceDueCents > 0 && (
            <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-destructive/40 bg-destructive/10 p-4 sm:flex-row sm:items-center">
              <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
              <p className="flex-1 text-sm"><strong>{usd(extras.data.balanceDueCents)} is due.</strong> Pay it now to keep booking without interruption.</p>
              {extras.data.payUrl
                ? <Button asChild size="sm"><a href={extras.data.payUrl} target="_blank" rel="noopener noreferrer">Pay now</a></Button>
                : <Button size="sm" disabled={Boolean(busy)} onClick={portal} loading={busy === 'portal'} loadingText="Opening…">Update payment method</Button>}
            </div>
          )}

          {clientSecret && environment ? (
            <section className="space-y-4">
              <Button variant="ghost" disabled={Boolean(busy)} onClick={close} loading={busy === 'close'} loadingText="Closing…"><ArrowLeft className="h-4 w-4" />Back</Button>
              <EmbeddedCheckoutProvider stripe={getStripe()} options={{ clientSecret }}><EmbeddedCheckout /></EmbeddedCheckoutProvider>
            </section>
          ) : extras.data && environment && (
            <>
              <Tabs value={activeView} onValueChange={setActiveView} className="min-w-0">
                <TabsList aria-label="Billing views" className="grid h-auto w-full grid-cols-4 overflow-visible">
                  <TabsTrigger value="plan" className="min-h-11 px-1">My plan</TabsTrigger>
                  <TabsTrigger value="purchase" className="min-h-11 px-1">Buy</TabsTrigger>
                  <TabsTrigger value="history" className="min-h-11 px-1">History</TabsTrigger>
                  <TabsTrigger value="settings" className="min-h-11 px-1">Settings</TabsTrigger>
                </TabsList>
                <TabsContent value="plan" className="mt-5 space-y-5">
                  <MembershipCard membership={membership} extras={extras.data} environment={environment} busy={busy} onPortal={portal}
                    changesLockedNote={awaitingFirstPayment ? 'Carried over from PunchPass. Your first payment here is on your renewal date; plan changes and holds open up after that.' : null} />
                  {needsCard && transfer.data && transferPlan && <>
                    {needsPolicy && extras.data.policy && <PolicyConsent policy={extras.data.policy} acceptedAt={extras.data.policyAcceptedAt} />}
                    <TransferCard transfer={transfer.data} planName={transferPlan.name} price={Number(transferPlan.price)} blockedReason={blockedReason} busy={busy} onCheckout={checkout} />
                  </>}
                  {!subscribed && !needsCard && <Button variant="outline" onClick={() => setActiveView('purchase')}>Choose a membership or add credits</Button>}
                  <Accordion type="single" collapsible>
                    <AccordionItem value="consultation"><AccordionTrigger>Personal coaching</AccordionTrigger><AccordionContent><ConsultationCard latest={extras.data.consultation} /></AccordionContent></AccordionItem>
                  </Accordion>
                </TabsContent>
                <TabsContent value="purchase" className="mt-5 space-y-5">
                  {extras.data.policy && (!unlimited || needsPolicy) && <PolicyConsent policy={extras.data.policy} acceptedAt={extras.data.policyAcceptedAt} />}
                  {needsCard && transfer.data && transferPlan && <TransferCard transfer={transfer.data} planName={transferPlan.name} price={Number(transferPlan.price)} blockedReason={blockedReason} busy={busy} onCheckout={checkout} />}
                  <PurchaseOptions products={extras.data.products} showMemberships={!subscribed && !needsCard} existingMember={Boolean(transfer.data)} showPacks={!unlimited} busy={busy} onCheckout={checkout} blockedReason={blockedReason} />
                  {unlimited && <p className="py-4 text-sm text-muted-foreground">Your plan includes unlimited classes. No extra class credits needed.</p>}
                </TabsContent>
                <TabsContent value="history" className="mt-5">{user && <BillingHistory userId={user.id} />}</TabsContent>
                <TabsContent value="settings" className="mt-5 space-y-5">
                  <CommunicationPreferences />
                  {extras.data.policy && <PolicyConsent policy={extras.data.policy} acceptedAt={extras.data.policyAcceptedAt} />}
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>

    </>
  );
}
