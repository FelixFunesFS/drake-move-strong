import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';

export type AccessLevel = 'public' | 'member' | 'vip';

/** What the signed-in member's plan unlocks. The database decides (`can_access_video`), so screens and data rules always agree. */
export function useContentAccess() {
  const { user } = useAuth();
  const access = useQuery({
    queryKey: ['content-access', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      const [member, vip] = await Promise.all([
        supabase.rpc('can_access_video', { _user_id: user!.id, _access_level: 'member' }),
        supabase.rpc('can_access_video', { _user_id: user!.id, _access_level: 'vip' }),
      ]);
      if (member.error) throw member.error;
      if (vip.error) throw vip.error;
      return { member: Boolean(member.data), vip: Boolean(vip.data) };
    },
  });
  const hasMembership = Boolean(access.data?.member);
  const isVIP = Boolean(access.data?.vip);
  const canAccessVideo = (level: AccessLevel) => level === 'public' || (level === 'member' ? hasMembership : isVIP);
  return { canAccessVideo, isVIP, hasMembership, isLoading: Boolean(user) && access.isLoading };
}
