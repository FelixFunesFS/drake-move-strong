import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getStripeEnvironment, type StripeEnv } from '@/lib/stripe';

export interface WalletPack { id: string; product_key: string; name: string; remaining: number; total: number; expires_at: string }
export interface Wallet { membership: number; packs: WalletPack[]; total: number }
export interface MemberHold { id: string; weeks: number; reason: string; status: string; starts_at: string | null; ends_at: string | null; decision_note: string | null; created_at: string }
export const RECURRING_PLAN_KEYS = ['drake_foundation_four_week', 'drake_longevity_four_week'] as const;

/** Everything the member billing screen shows beyond the membership itself: wallet pools, packs for sale, holds, balance due, policies. */
export function useMemberBilling(userId?: string) {
  let environment: StripeEnv | null = null;
  try { environment = getStripeEnvironment(); } catch { environment = null; }
  return useQuery({
    queryKey: ['billing', 'extras', userId, environment],
    enabled: Boolean(userId && environment),
    refetchInterval: 30_000,
    queryFn: async () => {
      const [wallet, holds, balance, products, policy, plans, consultation, openInvoice] = await Promise.all([
        supabase.rpc('billing_wallet_breakdown', { _user_id: userId!, _environment: environment! }),
        supabase.from('membership_holds').select('id,weeks,reason,status,starts_at,ends_at,decision_note,created_at').eq('user_id', userId!).eq('environment', environment!).order('created_at', { ascending: false }).limit(3),
        supabase.from('member_balances').select('balance_due_cents,open_invoices').eq('user_id', userId!).eq('environment', environment!).maybeSingle(),
        supabase.from('credit_products').select('product_key,name,description,credits,price_cents,valid_days').eq('is_active', true).gt('price_cents', 0).order('sort_order'),
        supabase.from('studio_policies').select('id,version,title,body,published_at').order('version', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('membership_plans').select('id,name,price,billing_price_key,class_credits,unlimited_classes').in('billing_price_key', [...RECURRING_PLAN_KEYS]),
        supabase.from('consultation_requests').select('id,status,created_at').eq('user_id', userId!).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('invoices').select('hosted_invoice_url').eq('user_id', userId!).eq('environment', environment!).eq('status', 'open').order('created_at').limit(1).maybeSingle(),
      ]);
      for (const result of [wallet, holds, balance, products, policy, plans, consultation, openInvoice]) if (result.error) throw result.error;
      const acceptance = policy.data
        ? await supabase.from('policy_acceptances').select('accepted_at').eq('user_id', userId!).eq('policy_id', policy.data.id).maybeSingle()
        : { data: null, error: null };
      if (acceptance.error) throw acceptance.error;
      const now = Date.now();
      const hold = ((holds.data ?? []) as MemberHold[]).find(row => row.status === 'requested' || (row.status === 'approved' && row.ends_at && new Date(row.ends_at).getTime() > now)) ?? null;
      return {
        wallet: (wallet.data ?? { membership: 0, packs: [], total: 0 }) as unknown as Wallet,
        hold,
        lastDecidedHold: ((holds.data ?? []) as MemberHold[]).find(row => row.status === 'declined') ?? null,
        balanceDueCents: balance.data?.balance_due_cents ?? 0,
        payUrl: openInvoice.data?.hosted_invoice_url ?? null,
        products: products.data ?? [],
        policy: policy.data,
        policyAcceptedAt: acceptance.data?.accepted_at ?? null,
        plans: plans.data ?? [],
        consultation: consultation.data,
      };
    },
  });
}

export const usd = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
