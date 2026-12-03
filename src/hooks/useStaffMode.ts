import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import {
  resolveDefaultStaffMode,
  staffHomePath,
  getStoredStaffMode,
  setStoredStaffMode,
  type StaffMode,
  type StaffSessionWindow,
} from '@/lib/staffMode';

export function useStaffMode() {
  const { user, isAdmin, isCoach } = useAuth();
  const isStaff = isAdmin || isCoach;

  const sessionsQuery = useQuery({
    queryKey: ['staff-mode-window', user?.id],
    enabled: Boolean(user?.id && isStaff),
    staleTime: 60_000,
    queryFn: async () => {
      const now = Date.now();
      const from = new Date(now - 90 * 60_000).toISOString();
      const to = new Date(now + 45 * 60_000).toISOString();
      const { data, error } = await supabase
        .from('class_schedules')
        .select('id,start_time,status,coach_id,classes!inner(coach_id)')
        .gte('start_time', from)
        .lte('start_time', to)
        .eq('status', 'scheduled')
        .order('start_time');
      if (error) throw error;
      return ((data ?? []) as unknown as Array<StaffSessionWindow & { coach_id: string | null; classes: { coach_id: string | null } }>)
        .filter(s => s.coach_id === user!.id || s.classes?.coach_id === user!.id);
    },
  });

  const { mode: defaultMode, activeClassId } = resolveDefaultStaffMode({
    isAdmin,
    isCoach,
    sessions: sessionsQuery.data ?? [],
  });

  const stored = getStoredStaffMode();
  const effectiveMode: StaffMode = !isAdmin ? 'coach' : (stored ?? defaultMode);

  return {
    isStaff,
    isDualRole: isAdmin,
    defaultMode,
    effectiveMode,
    activeClassId,
    defaultHomePath: staffHomePath(effectiveMode, effectiveMode === 'coach' ? activeClassId : null),
    isLoading: sessionsQuery.isLoading,
    rememberMode: setStoredStaffMode,
  };
}