import { createStripeClient, verifyWebhook } from '../_shared/stripe.ts';
import { corsHeaders, database, json } from '../_shared/billing.ts';

const iso = (value: number | undefined) => value ? new Date(value * 1000).toISOString() : null;
const objectId = (value: any): string | null => typeof value === 'string' ? value : value?.id || null;
const status = (value: string) => ({ trialing: 'active', active: 'active', past_due: 'past_due', incomplete: 'pending', incomplete_expired: 'expired', canceled: 'cancelled', unpaid: 'past_due', paused: 'paused' }[value] || 'pending');

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const environment = new URL(req.url).searchParams.get('env');
  if (environment !== 'sandbox' && environment !== 'live') return json({ error: 'Invalid environment' }, 400);
  let event;
  try { event = await verifyWebhook(req, environment); }
  catch { return json({ error: 'Invalid webhook signature' }, 400); }
  if (event.livemode !== (environment === 'live')) return json({ error: 'Environment mismatch' }, 400);
  try {
    const stripe = createStripeClient(environment);
    const db = database();
    const duplicate = await db.from('stripe_events').select('id').eq('id', event.id).maybeSingle();
    if (duplicate.error) throw duplicate.error;
    if (duplicate.data) return json({ received: true, result: 'duplicate' });
    const object = event.data.object;
    let userId = object.metadata?.userId || null;
    let subscription: any = null;
    let invoice: any = null;
    let introReference = null;
    let subscriptionId: string | null = null;
    if (event.type.startsWith('customer.subscription.')) subscriptionId = object.id;
    if (event.type.startsWith('invoice.')) {
      // Retrieve current invoice state so a late failure cannot undo a paid invoice.
      invoice = await stripe.invoices.retrieve(object.id, { expand: ['payments'] });
      subscriptionId = objectId(invoice.parent?.subscription_details?.subscription || invoice.subscription);
    }
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      subscriptionId = objectId(object.subscription);
      if (object.payment_status !== 'unpaid' && object.metadata?.price_key === 'drake_intro_free') introReference = object.id;
    }
    if (subscriptionId) {
      // Always reconcile the current subscription, not the potentially stale event snapshot.
      subscription = await stripe.subscriptions.retrieve(subscriptionId);
      userId = subscription.metadata?.userId || userId;
    }
    if (!userId && object.customer) {
      const customer = await stripe.customers.retrieve(objectId(object.customer) || '');
      if (!customer.deleted) userId = customer.metadata?.userId || null;
    }
    if (userId && !/^[0-9a-f-]{36}$/i.test(userId)) throw new Error('Invalid member reference');
    const item = subscription?.items?.data?.[0];
    const normalizedSubscription = subscription ? {
      id: subscription.id, customer: objectId(subscription.customer), price_key: item?.price?.lookup_key || item?.price?.metadata?.lovable_external_id,
      status: status(subscription.status), period_start: iso(item?.current_period_start || subscription.current_period_start),
      period_end: iso(item?.current_period_end || subscription.current_period_end), cancel_at_period_end: subscription.cancel_at_period_end,
    } : null;
    const normalizedInvoice = invoice ? {
      id: invoice.id, amount_due: invoice.amount_due, amount_paid: invoice.amount_paid, currency: invoice.currency,
      status: invoice.status, hosted_invoice_url: invoice.hosted_invoice_url, invoice_pdf: invoice.invoice_pdf,
      period_start: iso(invoice.lines?.data?.[0]?.period?.start || invoice.period_start), period_end: iso(invoice.lines?.data?.[0]?.period?.end || invoice.period_end),
      paid_at: iso(invoice.status_transitions?.paid_at), billing_reason: invoice.billing_reason,
      payment_intent: objectId(invoice.payments?.data?.find((payment: any) => payment.payment?.type === 'payment_intent')?.payment?.payment_intent || invoice.payment_intent),
    } : null;
    const { data, error } = await db.rpc('process_billing_event', {
      _event_id: event.id, _event_type: event.type, _environment: environment, _event_created: event.created,
      _user_id: userId, _subscription: normalizedSubscription, _invoice: normalizedInvoice, _intro_reference: introReference,
    });
    if (error) throw error;
    return json({ received: true, result: data });
  } catch (error) {
    console.error('Payment reconciliation failed:', error instanceof Error ? error.message : error);
    // Transient failures must be retried; do not record the event as successful.
    return json({ error: 'Payment reconciliation failed; retry required' }, 500);
  }
});