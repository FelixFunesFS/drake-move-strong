// Membership changes that need the payment provider: plan changes, holds, refunds, plus member requests that alert the owner.
// Every action re-checks the caller server-side; admin actions require the admin role from user_roles.
import { createStripeClient } from '../_shared/stripe.ts';
import { authenticatedUser, database, endpoint, environmentSchema, json, z } from '../_shared/billing.ts';
import { holdEndAction, holdWindow, PLAN_KEYS, planChangeKind, refundableCents } from '../_shared/billingPolicy.ts';
import { sendOpsAlert } from '../_shared/opsAlerts.ts';

const uuid = z.string().uuid();
const note = z.string().trim().max(500).optional();
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('preview_plan_change'), environment: environmentSchema, target: z.enum(PLAN_KEYS) }),
  z.object({ action: z.literal('change_plan'), environment: environmentSchema, target: z.enum(PLAN_KEYS) }),
  z.object({ action: z.literal('cancel_plan_change'), environment: environmentSchema }),
  z.object({ action: z.literal('request_hold'), environment: environmentSchema, weeks: z.number().int().min(1).max(12), reason: z.string().trim().min(3).max(500) }),
  z.object({ action: z.literal('request_consultation'), goals: z.string().trim().min(10).max(1000), availability: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal('decide_hold'), holdId: uuid, approve: z.boolean(), weeks: z.number().int().min(1).max(12).optional(), note }),
  z.object({ action: z.literal('end_hold'), holdId: uuid, note }),
  z.object({ action: z.literal('admin_cancel'), membershipId: uuid, when: z.enum(['period_end', 'now', 'resume']), reason: z.string().trim().min(5).max(500) }),
  z.object({ action: z.literal('refund'), invoiceId: uuid, amountCents: z.number().int().min(50).max(1_000_000), reason: z.string().trim().min(5).max(500), removeCredits: z.number().int().min(0).max(100).default(0) }),
]);

type Db = ReturnType<typeof database>;
type Plan = { id: string; name: string; price: number; billing_price_key: string | null };
const escapeHtml = (value: string) => value.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char] as string));
const unix = (date: Date) => Math.floor(date.getTime() / 1000);

async function requireAdmin(db: Db, userId: string) {
  const { data, error } = await db.rpc('has_role', { _user_id: userId, _role: 'admin' });
  if (error) throw error;
  if (!data) throw new Error('Admin access required');
}

/** The member's recurring membership with its plan; holds and plan changes only apply to these. */
async function recurringMembership(db: Db, filter: { userId: string; environment: string } | { membershipId: string }) {
  let query = db.from('memberships')
    .select('id,user_id,status,environment,stripe_subscription_id,billing_period_end,cancel_at_period_end,pending_plan_id,pending_change_at,plan_id,membership_plans!inner(id,name,price,billing_price_key,billing_interval)')
    .eq('membership_plans.billing_interval', 'four_week').not('stripe_subscription_id', 'is', null);
  query = 'membershipId' in filter ? query.eq('id', filter.membershipId) : query.eq('user_id', filter.userId).eq('environment', filter.environment).in('status', ['active', 'past_due', 'pending', 'paused']);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('No active membership found.');
  return { ...data, plan: data.membership_plans as unknown as Plan };
}

async function memberName(db: Db, userId: string) {
  const { data } = await db.from('profiles').select('first_name,last_name,email').eq('id', userId).maybeSingle();
  return { name: `${data?.first_name ?? ''} ${data?.last_name ?? ''}`.trim() || data?.email || 'A member', email: data?.email ?? '' };
}

/** Queues the member's email and sends it right away (the hourly run is only the fallback). */
async function notifyMember(db: Db, eventType: string, userId: string, entityId: string, payload: Record<string, unknown>) {
  const { error } = await db.from('domain_events').insert({ event_type: eventType, user_id: userId, entity_type: 'membership', entity_id: entityId, payload, idempotency_key: `${eventType}:${entityId}:${Date.now()}` });
  if (error) { console.error(`Could not queue ${eventType}:`, error.message); return; }
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return;
  const work = fetch(`${url}/functions/v1/process-messaging-outbox`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' }).then(response => response.body?.cancel()).catch(() => undefined);
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(work);
}

endpoint(async req => {
  const user = await authenticatedUser(req);
  const input = schema.parse(await req.json());
  const db = database();

  if (input.action === 'request_consultation') {
    const { data, error } = await db.from('consultation_requests').insert({ user_id: user.id, goals: input.goals, availability: input.availability || null }).select('id').single();
    if (error) {
      if (error.code === '23505') throw new Error('You already have an open consultation request. We will be in touch soon.');
      throw error;
    }
    const who = await memberName(db, user.id);
    await sendOpsAlert(db, `consultation:${data.id}`, `Mobility consultation request from ${who.name}`,
      `<p><strong>${escapeHtml(who.name)}</strong> (${escapeHtml(who.email)}) asked for a free mobility consultation.</p><p><strong>Goals:</strong> ${escapeHtml(input.goals)}</p><p><strong>Availability:</strong> ${escapeHtml(input.availability || 'Not given')}</p><p>Reply to them directly, then mark it handled in Admin → Membership Settings → Requests.</p>`, { throttle: false });
    return json({ requested: true });
  }

  if (input.action === 'request_hold') {
    const { data, error } = await db.rpc('request_membership_hold_internal', { _user_id: user.id, _environment: input.environment, _weeks: input.weeks, _reason: input.reason });
    if (error) throw error;
    const who = await memberName(db, user.id);
    await sendOpsAlert(db, `hold:${data}`, `Membership hold request from ${who.name}`,
      `<p><strong>${escapeHtml(who.name)}</strong> (${escapeHtml(who.email)}) asked to hold their membership for <strong>${input.weeks} week${input.weeks === 1 ? '' : 's'}</strong>, starting when their current paid cycle ends.</p><p><strong>Reason:</strong> ${escapeHtml(input.reason)}</p><p>Approve or decline it in Admin → Membership Settings → Requests.</p>`, { throttle: false });
    return json({ requested: true, id: data });
  }

  if (input.action === 'preview_plan_change' || input.action === 'change_plan') {
    const membership = await recurringMembership(db, { userId: user.id, environment: input.environment });
    if (membership.status !== 'active') throw new Error('Your membership payment needs attention before the plan can be changed.');
    if (membership.cancel_at_period_end) throw new Error('Your membership is set to end. Resume it under Manage payments before changing plans.');
    if (membership.pending_plan_id) throw new Error('A plan change is already scheduled. Cancel it first to choose again.');
    const { data: hold } = await db.from('membership_holds').select('id').eq('membership_id', membership.id).in('status', ['requested', 'approved']).gt('ends_at', new Date().toISOString()).limit(1);
    const { data: openRequest } = await db.from('membership_holds').select('id').eq('membership_id', membership.id).eq('status', 'requested').limit(1);
    if (hold?.length || openRequest?.length) throw new Error('Plans cannot be changed while a hold is requested or scheduled.');
    const { data: target, error: targetError } = await db.from('membership_plans').select('id,name,price,billing_price_key').eq('billing_price_key', input.target).eq('is_active', true).maybeSingle();
    if (targetError) throw targetError;
    if (!target) throw new Error('That plan is not available.');
    const kind = planChangeKind(Number(membership.plan.price), Number(target.price));
    if (kind === 'same' || target.id === membership.plan_id) throw new Error('You are already on this plan.');

    const stripe = createStripeClient(input.environment);
    const subscription = await stripe.subscriptions.retrieve(membership.stripe_subscription_id as string);
    // A membership carried over from PunchPass has not been charged here yet; changing plan now would hand out weeks nobody paid for.
    if (subscription.status === 'trialing' || subscription.metadata?.transfer === 'punchpass') {
      const { count, error: paidError } = await db.from('invoices').select('id', { count: 'exact', head: true }).eq('membership_id', membership.id).eq('status', 'paid').gt('amount_paid', 0);
      if (paidError) throw paidError;
      if (!count) throw new Error('You can change plans after your first payment here.');
    }
    const item = subscription.items.data[0];
    const price = (await stripe.prices.list({ lookup_keys: [input.target], active: true })).data[0];
    if (!item || !price) throw new Error('That plan is not available in this payment environment yet.');
    const effective = membership.billing_period_end;

    if (input.action === 'preview_plan_change') {
      let amountDueCents: number | null = null;
      if (kind === 'upgrade') {
        try {
          const preview = await stripe.invoices.createPreview({ customer: subscription.customer as string, subscription: subscription.id, subscription_details: { items: [{ id: item.id, price: price.id }], proration_behavior: 'always_invoice' } });
          amountDueCents = preview.amount_due;
        } catch (error) { console.warn('Proration preview unavailable:', error instanceof Error ? error.message : error); }
      }
      return json({ kind, targetName: target.name, targetPriceCents: Math.round(Number(target.price) * 100), amountDueCents, effective });
    }

    if (kind === 'upgrade') {
      // Charged today for the difference; if the card fails nothing changes.
      await stripe.subscriptions.update(subscription.id, { items: [{ id: item.id, price: price.id }], proration_behavior: 'always_invoice', payment_behavior: 'error_if_incomplete' });
      await db.from('audit_log').insert({ actor_id: user.id, action: 'membership.plan_upgrade', target_type: 'membership', target_id: membership.id, reason: `${membership.plan.name} → ${target.name}` });
      return json({ changed: 'now', targetName: target.name });
    }
    // Downgrade: mark it first so the payment notice cannot switch the plan before the paid cycle ends.
    const marked = await db.from('memberships').update({ pending_plan_id: target.id, pending_change_at: effective }).eq('id', membership.id);
    if (marked.error) throw marked.error;
    try {
      await stripe.subscriptions.update(subscription.id, { items: [{ id: item.id, price: price.id }], proration_behavior: 'none' });
    } catch (error) {
      await db.from('memberships').update({ pending_plan_id: null, pending_change_at: null }).eq('id', membership.id);
      throw error;
    }
    await db.from('audit_log').insert({ actor_id: user.id, action: 'membership.plan_downgrade_scheduled', target_type: 'membership', target_id: membership.id, reason: `${membership.plan.name} → ${target.name}`, metadata: { effective } });
    await notifyMember(db, 'plan.change_scheduled', user.id, membership.id, { membership_id: membership.id, environment: input.environment, new_plan: target.name, effective_date: effective });
    return json({ changed: 'renewal', targetName: target.name, effective });
  }

  if (input.action === 'cancel_plan_change') {
    const membership = await recurringMembership(db, { userId: user.id, environment: input.environment });
    if (!membership.pending_plan_id) throw new Error('No plan change is scheduled.');
    if (!membership.plan.billing_price_key) throw new Error('Your current plan cannot be restored online. Contact the studio.');
    const stripe = createStripeClient(input.environment);
    const subscription = await stripe.subscriptions.retrieve(membership.stripe_subscription_id as string);
    const item = subscription.items.data[0];
    const price = (await stripe.prices.list({ lookup_keys: [membership.plan.billing_price_key], active: true })).data[0];
    if (!item || !price) throw new Error('Your current plan cannot be restored online. Contact the studio.');
    await stripe.subscriptions.update(subscription.id, { items: [{ id: item.id, price: price.id }], proration_behavior: 'none' });
    const cleared = await db.from('memberships').update({ pending_plan_id: null, pending_change_at: null }).eq('id', membership.id);
    if (cleared.error) throw cleared.error;
    await db.from('audit_log').insert({ actor_id: user.id, action: 'membership.plan_change_cancelled', target_type: 'membership', target_id: membership.id });
    return json({ cancelled: true });
  }

  // ----- Admin actions -----
  await requireAdmin(db, user.id);

  if (input.action === 'decide_hold' || input.action === 'end_hold') {
    const { data: hold, error } = await db.from('membership_holds').select('*').eq('id', input.holdId).maybeSingle();
    if (error) throw error;
    if (!hold) throw new Error('Hold not found.');
    const membership = await recurringMembership(db, { membershipId: hold.membership_id });
    const stripe = createStripeClient(hold.environment as 'sandbox' | 'live');
    const record = async (status: string, starts: Date | null, ends: Date | null, weeks: number | null) => {
      const saved = await db.rpc('set_membership_hold_internal', { _hold_id: hold.id, _actor: user.id, _status: status, _starts: starts?.toISOString() ?? null, _ends: ends?.toISOString() ?? null, _weeks: weeks, _note: input.note ?? null });
      if (saved.error) throw saved.error;
    };

    if (input.action === 'decide_hold') {
      if (hold.status !== 'requested') throw new Error('This hold was already updated. Refresh and try again.');
      if (!input.approve) {
        await record('declined', null, null, null);
        await notifyMember(db, 'hold.declined', hold.user_id, hold.id, { membership_id: membership.id, environment: hold.environment, note: input.note ?? '' });
        return json({ status: 'declined' });
      }
      if (membership.status !== 'active' || membership.cancel_at_period_end) throw new Error('This membership is not in good standing, so it cannot be put on hold.');
      const weeks = input.weeks ?? hold.weeks;
      const { starts, ends } = holdWindow(membership.billing_period_end as string, weeks);
      // Moving the next charge to the end of the hold pauses billing; the member keeps the cycle already paid for.
      await stripe.subscriptions.update(membership.stripe_subscription_id as string, { trial_end: unix(ends), proration_behavior: 'none' });
      await record('approved', starts, ends, weeks);
      await notifyMember(db, 'hold.approved', hold.user_id, hold.id, { membership_id: membership.id, environment: hold.environment, hold_start: starts.toISOString(), hold_end: ends.toISOString(), note: input.note ?? '' });
      return json({ status: 'approved', starts: starts.toISOString(), ends: ends.toISOString() });
    }

    if (hold.status !== 'approved') throw new Error('Only an approved hold can be ended.');
    const action = holdEndAction(new Date(), new Date(hold.starts_at as string), new Date(hold.ends_at as string));
    if (action === 'restore_renewal') await stripe.subscriptions.update(membership.stripe_subscription_id as string, { trial_end: unix(new Date(hold.starts_at as string)), proration_behavior: 'none' });
    if (action === 'resume_now') await stripe.subscriptions.update(membership.stripe_subscription_id as string, { trial_end: 'now', proration_behavior: 'none' });
    await record(action === 'restore_renewal' ? 'cancelled' : 'ended', null, null, null);
    return json({ status: action === 'restore_renewal' ? 'cancelled' : 'ended', billing: action });
  }

  if (input.action === 'admin_cancel') {
    const membership = await recurringMembership(db, { membershipId: input.membershipId });
    if (!['active', 'past_due', 'pending', 'paused'].includes(membership.status ?? '')) throw new Error('This membership has already ended.');
    const stripe = createStripeClient(membership.environment as 'sandbox' | 'live');
    const id = membership.stripe_subscription_id as string;
    if (input.when === 'now') await stripe.subscriptions.cancel(id);
    else await stripe.subscriptions.update(id, { cancel_at_period_end: input.when === 'period_end' });
    await db.from('audit_log').insert({ actor_id: user.id, action: `membership.cancel_${input.when}`, target_type: 'membership', target_id: membership.id, reason: input.reason, metadata: { user_id: membership.user_id } });
    return json({ cancelled: input.when });
  }

  if (input.action === 'refund') {
    const { data: invoice, error } = await db.from('invoices').select('id,user_id,environment,stripe_invoice_id,amount_paid,refunded_amount,status').eq('id', input.invoiceId).maybeSingle();
    if (error) throw error;
    if (!invoice || !invoice.environment) throw new Error('Invoice not found.');
    const available = refundableCents(invoice);
    if (invoice.status !== 'paid' || available <= 0) throw new Error('This invoice has nothing left to refund.');
    if (input.amountCents > available) throw new Error(`The most that can be refunded is $${(available / 100).toFixed(2)}.`);
    const stripe = createStripeClient(invoice.environment as 'sandbox' | 'live');
    const { data: payment } = await db.from('payments').select('stripe_payment_intent_id').eq('invoice_id', invoice.id).order('created_at', { ascending: false }).limit(1).maybeSingle();
    let paymentIntent = payment?.stripe_payment_intent_id ?? null;
    if (!paymentIntent && invoice.stripe_invoice_id) {
      const remote = await stripe.invoices.retrieve(invoice.stripe_invoice_id, { expand: ['payments'] });
      // deno-lint-ignore no-explicit-any
      const found = (remote as any).payments?.data?.find((entry: any) => entry.payment?.type === 'payment_intent')?.payment?.payment_intent;
      paymentIntent = typeof found === 'string' ? found : found?.id ?? null;
    }
    if (!paymentIntent) throw new Error('No card payment is linked to this invoice, so it cannot be refunded here.');
    await stripe.refunds.create({ payment_intent: paymentIntent, amount: input.amountCents, reason: 'requested_by_customer', metadata: { invoice_id: invoice.id, refunded_by: user.id } },
      { idempotencyKey: `refund-${invoice.id}-${invoice.refunded_amount ?? 0}-${input.amountCents}` });
    const recorded = await db.rpc('record_admin_refund_internal', { _actor: user.id, _invoice_id: invoice.id, _refunded_total: (invoice.refunded_amount ?? 0) + input.amountCents, _reason: input.reason, _remove_credits: input.removeCredits });
    if (recorded.error) throw recorded.error;
    return json({ refundedCents: input.amountCents, creditsRemoved: recorded.data ?? 0 });
  }

  return json({ error: 'Unknown action' }, 400);
});
