import { createStripeClient } from '../_shared/stripe.ts';
import { requireUsdPrice, USD_CHECKOUT_OPTIONS } from '../_shared/checkoutCurrency.ts';
import { authenticatedUser, database, endpoint, environmentSchema, json, returnOrigin, z } from '../_shared/billing.ts';
import { transferBillingStart } from '../_shared/billingPolicy.ts';
import { formatStudio } from '../_shared/messageRenderer.ts';

async function resolveOrCreateCustomer(
  stripe: ReturnType<typeof createStripeClient>,
  options: { email?: string; userId?: string },
): Promise<string> {
  if (options.userId && !/^[a-zA-Z0-9_-]+$/.test(options.userId)) throw new Error('Invalid userId');
  if (options.userId) {
    const found = await stripe.customers.search({ query: `metadata['userId']:'${options.userId}'`, limit: 1 });
    if (found.data.length) return found.data[0].id;
  }
  if (options.email) {
    const existing = await stripe.customers.list({ email: options.email, limit: 1 });
    if (existing.data.length) {
      const customer = existing.data[0];
      if (options.userId && customer.metadata?.userId !== options.userId) {
        await stripe.customers.update(customer.id, { metadata: { ...customer.metadata, userId: options.userId } });
      }
      return customer.id;
    }
  }
  const created = await stripe.customers.create({
    ...(options.email && { email: options.email }),
    ...(options.userId && { metadata: { userId: options.userId } }),
  });
  return created.id;
}

const MEMBERSHIP_KEYS = new Set(['drake_intro_free', 'drake_foundation_four_week', 'drake_longevity_four_week', 'drake_longevity_first_cycle']);
const schema = z.object({ environment: environmentSchema, priceId: z.string().regex(/^[a-z0-9_]+$/).max(60) });
endpoint(async req => {
  const user = await authenticatedUser(req);
  const { environment, priceId } = schema.parse(await req.json());
  const origin = returnOrigin(req);
  const db = database();
  // Class packs and drop-ins are listed in credit_products; everything else must be one of the membership offers.
  const pack = MEMBERSHIP_KEYS.has(priceId) ? null : (await db.from('credit_products').select('product_key,name,price_cents').eq('product_key', priceId).eq('is_active', true).maybeSingle()).data;
  if (!pack && !MEMBERSHIP_KEYS.has(priceId)) throw new Error('This option is no longer available.');
  const waiver = await db.rpc('has_signed_required_contracts', { _user_id: user.id });
  if (waiver.error) throw waiver.error;
  if (!waiver.data) throw new Error('Please sign your required waiver in Contracts before purchasing.');
  // A member carried over from PunchPass is an existing member: no new-member offers, and the first charge waits for their PunchPass renewal date.
  const transfer = (await db.from('member_imports').select('plan_key,next_billing_date,billing_started_at').eq('claimed_by', user.id).eq('environment', environment)
    .order('claimed_at', { ascending: false }).limit(1).maybeSingle()).data;
  if (transfer && (priceId === 'drake_intro_free' || priceId === 'drake_longevity_first_cycle')) throw new Error('This offer is for new members. Your membership carried over from PunchPass.');
  const reserved = await db.rpc('reserve_billing_checkout', { _user_id: user.id, _environment: environment, _price_key: priceId });
  if (reserved.error) throw reserved.error;
  const reservation = reserved.data;
  const stripe = createStripeClient(environment);
  try {
    if (reservation.session_id) {
      const existing = await stripe.checkout.sessions.retrieve(reservation.session_id);
      if (existing.status !== 'open') throw new Error('This checkout has completed or expired. Reload Billing to continue.');
      if (existing.currency === 'usd' && existing.adaptive_pricing?.enabled === false && existing.client_secret) return json({ clientSecret: existing.client_secret });
      await stripe.checkout.sessions.expire(existing.id);
    }
    const customer = await resolveOrCreateCustomer(stripe, { userId: user.id, email: user.email });
    if (!pack) {
      const subscriptions = await stripe.subscriptions.list({ customer, status: 'all', limit: 100 });
      if (subscriptions.data.some(sub => ['active', 'trialing', 'past_due', 'incomplete', 'paused', 'unpaid'].includes(sub.status))) throw new Error('You already have a membership. Manage it through Billing.');
      if (priceId === 'drake_longevity_first_cycle' && subscriptions.data.length) throw new Error('The first-cycle offer is for new memberships only.');
    }
    const key = priceId === 'drake_longevity_first_cycle' ? 'drake_longevity_four_week' : priceId;
    const prices = await stripe.prices.list({ lookup_keys: [key], active: true });
    const price = prices.data[0];
    if (!price) throw new Error('This option is not available in this payment environment yet.');
    requireUsdPrice(price.currency);
    const recurring = price.type === 'recurring';
    if (recurring && (price.recurring?.interval !== 'week' || price.recurring.interval_count !== 4)) throw new Error('Membership billing must be configured for four-week cycles before checkout.');
    if (pack && (recurring || price.unit_amount !== pack.price_cents)) throw new Error('This class pack price is being updated. Please try again later or contact the studio.');
    let coupon: string | undefined;
    if (priceId === 'drake_longevity_first_cycle') {
      // Coupons are environment-local and are not catalog-sync objects.
      const product = typeof price.product === 'string' ? price.product : price.product.id;
      try { coupon = (await stripe.coupons.retrieve('drake_first_cycle_half')).id; }
      catch (error) {
        if ((error as { code?: string }).code !== 'resource_missing') throw error;
        coupon = (await stripe.coupons.create({ id: 'drake_first_cycle_half', name: 'First cycle 50% off', percent_off: 50, duration: 'once', applies_to: { products: [product] } }, { idempotencyKey: 'drake-first-cycle-coupon' })).id;
      }
    }
    const carriedOver = Boolean(recurring && transfer && !transfer.billing_started_at && transfer.plan_key === priceId);
    const start = carriedOver && transfer?.next_billing_date ? transferBillingStart(transfer.next_billing_date) : null;
    const product = recurring ? null : await stripe.products.retrieve(typeof price.product === 'string' ? price.product : price.product.id);
    const session = await stripe.checkout.sessions.create({
      ...USD_CHECKOUT_OPTIONS,
      customer,
      line_items: [{ price: price.id, quantity: 1 }],
      mode: recurring ? 'subscription' : 'payment',
      ui_mode: 'embedded_page',
      return_url: `${origin}/member/billing?session_id={CHECKOUT_SESSION_ID}`,
      expires_at: Math.floor(Date.now() / 1000) + 1800,
      metadata: { userId: user.id, price_key: key, offer: priceId },
      ...(recurring
        ? { subscription_data: {
              metadata: { userId: user.id, offer: priceId, ...(start ? { transfer: 'punchpass' } : {}) },
              // No charge until the PunchPass renewal date: anchor the cycle there, or delay billing when it is more than one cycle away.
              ...(start?.kind === 'anchor' ? { billing_cycle_anchor: start.at, proration_behavior: 'none' } : start?.kind === 'delay' ? { trial_end: start.at } : {}),
            },
            ...(start ? { custom_text: { submit: { message: `Nothing is charged today. Your first payment is on ${formatStudio(new Date(start.at * 1000), { weekday: 'long', month: 'long', day: 'numeric' })}, your PunchPass renewal date.` } } } : {}) }
        : { payment_intent_data: { description: product?.name, metadata: { userId: user.id, price_key: key } },
            // A paid one-time purchase gets a real invoice, so it appears in billing history with a receipt.
            ...((price.unit_amount ?? 0) > 0 ? { invoice_creation: { enabled: true, invoice_data: { description: product?.name, metadata: { userId: user.id, price_key: key } } } } : {}) }),
      ...(coupon ? { discounts: [{ coupon }] } : {}),
      automatic_tax: { enabled: true },
      customer_update: { address: 'auto' },
    }, { idempotencyKey: `${reservation.request_id}-usd-only${start ? `-${start.kind}-${start.at}` : ''}` });
    const saved = await db.from('billing_checkouts').update({ session_id: session.id, expires_at: new Date(session.expires_at * 1000).toISOString() }).eq('user_id', user.id).eq('environment', environment).eq('request_id', reservation.request_id);
    if (saved.error) throw saved.error;
    return json({ clientSecret: session.client_secret });
  } catch (error) {
    if (!reservation.session_id) await db.from('billing_checkouts').delete().eq('request_id', reservation.request_id);
    throw error;
  }
});
