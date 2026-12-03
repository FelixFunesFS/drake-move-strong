import { loadStripe, type Stripe } from '@stripe/stripe-js';

export type StripeEnv = 'sandbox' | 'live';
const token = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN;
export function getStripeEnvironment(): StripeEnv {
  if (token?.startsWith('pk_test_')) return 'sandbox';
  if (token?.startsWith('pk_live_')) return 'live';
  throw new Error('Payments are not available yet. Complete live payment setup before accepting purchases.');
}
let stripePromise: Promise<Stripe | null> | null = null;
export function getStripe() {
  getStripeEnvironment();
  if (!token) throw new Error('Payments are not configured.');
  stripePromise ??= loadStripe(token);
  return stripePromise;
}