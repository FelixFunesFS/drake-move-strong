import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getStripeEnvironment } from '@/lib/stripe';

export function useBillingData(userId?: string) {
  let environment: 'sandbox' | 'live' | null = null;
  let configurationError = '';
  try { environment = getStripeEnvironment(); }
  catch (error) { configurationError = error instanceof Error ? error.message : 'Payments unavailable'; }
  const query = useQuery({
    queryKey: ['billing', userId, environment],
    enabled: !!userId && !!environment,
    refetchInterval: 15_000,
    queryFn: async () => {
      if (!userId || !environment) throw new Error('Billing unavailable');
      const [membership, balance, invoices, ledger] = await Promise.all([
        supabase.from('memberships').select('*, membership_plans(*)').eq('user_id', userId).eq('environment', environment).order('created_at', { ascending: false }).limit(1).maybeSingle(),
        supabase.rpc('billing_wallet_balance', { _user_id: userId, _environment: environment }),
        supabase.from('invoices').select('*').eq('user_id', userId).eq('environment', environment).order('created_at', { ascending: false }).limit(50),
        supabase.from('credit_ledger').select('*').eq('user_id', userId).eq('environment', environment).order('created_at', { ascending: false }).limit(50),
      ]);
      for (const result of [membership, balance, invoices, ledger]) if (result.error) throw result.error;
      return { membership: membership.data, balance: balance.data ?? 0, invoices: invoices.data ?? [], ledger: ledger.data ?? [] };
    },
  });
  return { ...query, environment, configurationError };
}