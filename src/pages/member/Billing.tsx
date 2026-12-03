import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmbeddedCheckout, EmbeddedCheckoutProvider } from '@stripe/react-stripe-js';
import { CreditCard, ArrowLeft, CheckCircle, ExternalLink, Loader2 } from 'lucide-react';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useBillingData } from '@/hooks/useBillingData';
import { BILLING_OFFERS } from '@/lib/billingRules';
import { getStripe } from '@/lib/stripe';
import { billingRequest } from '@/lib/billingClient';
import MemberLayout from '@/components/member/MemberLayout';
import { BillingHistory } from '@/components/member/BillingHistory';
import CommunicationPreferences from '@/components/member/CommunicationPreferences';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function Billing() {
  const { user } = useAuth();
  const { data, environment, configurationError, error, isLoading, refetch } = useBillingData(user?.id);
  const [params, setParams] = useSearchParams();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [failure, setFailure] = useState('');
  const [checkoutConflict, setCheckoutConflict] = useState(false);
  const [result, setResult] = useState('');
  const sessionId = params.get('session_id');
  useEffect(() => {
    if (!sessionId || !environment) return;
    let cancelled = false;
    billingRequest<{ status: string; paymentStatus: string }>('billing-session', { sessionId, environment })
      .then(async session => {
        if (cancelled) return;
        setResult(session.status === 'complete' ? session.paymentStatus === 'unpaid' ? 'Payment submitted; awaiting confirmation.' : 'Checkout complete. Your membership is updating.' : 'Checkout has not completed.');
        await refetch();
      }).catch(cause => { if (!cancelled) setFailure(cause.message); });
    return () => { cancelled = true; };
  }, [sessionId, environment]);

  async function checkout(priceId: string) {
    if (!environment) return;
    setBusy(priceId); setFailure(''); setCheckoutConflict(false); setResult(''); setParams({});
    try {
      const response = await billingRequest<{ clientSecret: string }>('create-checkout', { priceId, environment });
      setClientSecret(response.clientSecret);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Checkout unavailable';
      setFailure(message);
      setCheckoutConflict(message === 'A different checkout is already open. Close that checkout first.');
    }
    finally { setBusy(''); }
  }
  async function close() {
    if (!environment) return;
    setBusy('close');
    try { await billingRequest('billing-session', { environment, action: 'close' }); setClientSecret(null); setFailure(''); setCheckoutConflict(false); setResult('Unfinished checkout closed. You can choose a membership.'); }
    catch (cause) { setFailure(cause instanceof Error ? cause.message : 'Could not close checkout'); }
    finally { setBusy(''); }
  }
  async function portal() {
    if (!environment) return;
    const tab = window.open('about:blank', '_blank');
    setBusy('portal'); setFailure('');
    try {
      const response = await billingRequest<{ url: string }>('customer-portal', { environment });
      if (tab) { tab.opener = null; tab.location.href = response.url; }
      else setFailure('Allow pop-ups to open your billing account.');
    } catch (cause) { tab?.close(); setFailure(cause instanceof Error ? cause.message : 'Billing account unavailable'); }
    finally { setBusy(''); }
  }
  const membership = data?.membership;
  const subscribed = membership?.stripe_subscription_id && ['active','pending','past_due','paused'].includes(membership.status || '');
  return <><SEO title="Membership & Billing | Drake Fitness" description="Manage your Drake Fitness membership, credits and payment history." />
    <MemberLayout>
      <div className="space-y-8">
        <header><h1 className="font-hero text-3xl uppercase">Membership & Billing</h1><p className="mt-2 text-muted-foreground">Drake Fitness · Your membership, your momentum.</p></header>
        {environment === 'sandbox' && <div role="status" className="bg-accent text-accent-foreground border rounded-lg px-4 py-3 text-sm">Test payments only. No real money will be charged.</div>}
        {configurationError && <p role="alert" className="text-destructive">{configurationError}</p>}
        {(failure || error) && <div role="alert" className="border border-destructive rounded-lg p-4 text-destructive"><p>{failure || error?.message}</p>{checkoutConflict ? <Button variant="outline" disabled={!!busy} onClick={close} className="mt-3"><ArrowLeft className="h-4 w-4" />{busy === 'close' ? 'Closing…' : 'Close unfinished checkout'}</Button> : <Button asChild variant="link" className="px-0"><Link to="/member/contracts">Review contracts</Link></Button>}</div>}
        {result && <p role="status" className="flex items-start gap-2 text-primary"><CheckCircle className="h-5 w-5 shrink-0" />{result}</p>}
        {isLoading && <Loader2 aria-label="Loading membership" className="animate-spin h-6 w-6" />}
        {membership && <section className="border-y py-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:justify-between gap-4"><div><h2 className="font-heading text-xl font-semibold">{membership.membership_plans?.name}</h2><p className="capitalize text-muted-foreground">{membership.status?.replace('_',' ')}{membership.cancel_at_period_end ? ' · Ends after this cycle' : ''}</p></div><div><p className="text-sm text-muted-foreground">Available classes</p><p className="font-hero text-3xl">{membership.membership_plans?.unlimited_classes ? 'Unlimited' : data?.balance}</p></div></div>
          {membership.billing_period_end && <p className="text-sm text-muted-foreground">Current cycle ends {new Date(membership.billing_period_end).toLocaleDateString('en-US', { timeZone: 'America/New_York' })}</p>}
          {membership.status === 'past_due' && <p className="text-destructive">A payment needs attention. Update your payment method to keep your membership current.</p>}
          {membership.stripe_customer_id && <Button variant="outline" disabled={!!busy} onClick={portal}><ExternalLink className="mr-2 h-4 w-4" />Manage payments & cancellation</Button>}
        </section>}
        {clientSecret ? <section className="space-y-4"><Button variant="ghost" disabled={!!busy} onClick={close}><ArrowLeft className="mr-2 h-4 w-4" />Back to memberships</Button><EmbeddedCheckoutProvider stripe={getStripe()} options={{ clientSecret }}><EmbeddedCheckout /></EmbeddedCheckoutProvider></section> : !subscribed && environment && <section>
          <h2 className="font-hero text-xl uppercase mb-4">Choose your membership</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {BILLING_OFFERS.map(offer => <Card key={offer.key} className="shadow-card flex flex-col"><CardHeader><CardTitle className="font-heading text-lg">{offer.name}</CardTitle></CardHeader><CardContent className="flex flex-col flex-1 gap-4"><p className="font-hero text-4xl">${offer.price}<span className="font-sans text-sm text-muted-foreground ml-2">{offer.renewal ? '/ 4 weeks' : ''}</span></p><p className="text-sm text-muted-foreground flex-1">{offer.description}</p><Button disabled={!!busy || !!error} onClick={() => checkout(offer.key)}><CreditCard className="mr-2 h-4 w-4" />{busy === offer.key ? 'Preparing…' : offer.price === 0 ? 'Claim free intro' : 'Choose membership'}</Button></CardContent></Card>)}
          </div><p className="text-sm text-muted-foreground mt-4">Prices exclude any applicable tax. Recurring memberships renew every four weeks. Required waiver must be signed before purchase.</p>
        </section>}
        {user && <BillingHistory userId={user.id} />}
        <CommunicationPreferences />
      </div>
    </MemberLayout>
  </>;
}