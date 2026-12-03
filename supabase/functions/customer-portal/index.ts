import { createStripeClient } from '../_shared/stripe.ts';
import { authenticatedUser, endpoint, environmentSchema, json, returnOrigin, z } from '../_shared/billing.ts';
endpoint(async req => {
  const user = await authenticatedUser(req);
  const { environment } = z.object({ environment: environmentSchema }).parse(await req.json());
  const origin = returnOrigin(req);
  const stripe = createStripeClient(environment);
  const customers = await stripe.customers.search({ query: `metadata['userId']:'${user.id}'`, limit: 1 });
  const customer = customers.data[0];
  if (!customer) throw new Error('No billing account yet. Choose a membership first.');
  const configurations = await stripe.billingPortal.configurations.list({ active: true, limit: 1 });
  const configuration = configurations.data[0] || await stripe.billingPortal.configurations.create({
    business_profile: { headline: 'Drake Fitness Billing' },
    features: { payment_method_update: { enabled: true }, invoice_history: { enabled: true }, subscription_cancel: { enabled: true, mode: 'at_period_end' } },
  }, { idempotencyKey: 'drake-portal-configuration' });
  const session = await stripe.billingPortal.sessions.create({ customer: customer.id, configuration: configuration.id, return_url: `${origin}/member/billing` });
  return json({ url: session.url });
});