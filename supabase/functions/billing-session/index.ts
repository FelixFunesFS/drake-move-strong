import { createStripeClient } from '../_shared/stripe.ts';
import { authenticatedUser, database, endpoint, environmentSchema, json, z } from '../_shared/billing.ts';
endpoint(async req => {
  const user = await authenticatedUser(req);
  const { environment, sessionId, action } = z.object({ environment: environmentSchema, sessionId: z.string().startsWith('cs_').optional(), action: z.enum(['status','close']).default('status') }).parse(await req.json());
  const stripe = createStripeClient(environment);
  const db = database();
  if (action === 'close') {
    const { data, error } = await db.from('billing_checkouts').select('*').eq('user_id', user.id).eq('environment', environment).maybeSingle();
    if (error) throw error;
    if (data?.session_id) {
      const existing = await stripe.checkout.sessions.retrieve(data.session_id);
      if (existing.status === 'open') await stripe.checkout.sessions.expire(existing.id);
    }
    if (data) { const removed = await db.from('billing_checkouts').delete().eq('request_id', data.request_id); if (removed.error) throw removed.error; }
    return json({ closed: true });
  }
  if (!sessionId) throw new Error('Missing checkout session');
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.metadata?.userId !== user.id) return json({ error: 'Not your checkout session' }, 403);
  return json({ status: session.status, paymentStatus: session.payment_status, amountTotal: session.amount_total ?? null });
});