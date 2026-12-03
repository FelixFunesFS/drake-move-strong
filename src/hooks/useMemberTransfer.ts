import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { getStripeEnvironment, type StripeEnv } from '@/lib/stripe';

export interface MemberTransfer { id: string; plan_key: string | null; credits: number; next_billing_date: string | null; credits_expire_on: string | null; billing_started_at: string | null; claimed_at: string | null }

/** What came over from PunchPass for this member, if anything. */
export function useMemberTransfer(userId?: string) {
  let environment: StripeEnv | null = null;
  try { environment = getStripeEnvironment(); } catch { environment = null; }
  return useQuery({
    queryKey: ['billing', 'transfer', userId, environment],
    enabled: Boolean(userId && environment),
    queryFn: async () => {
      const { data, error } = await supabase.from('member_imports').select('id,plan_key,credits,next_billing_date,credits_expire_on,billing_started_at,claimed_at')
        .eq('claimed_by', userId!).eq('environment', environment!).order('claimed_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data as MemberTransfer | null;
    },
  });
}

/** A carried-over membership needs a card on file before it can continue. */
export const transferNeedsCard = (transfer: MemberTransfer | null | undefined) => Boolean(transfer?.plan_key && !transfer.billing_started_at);
