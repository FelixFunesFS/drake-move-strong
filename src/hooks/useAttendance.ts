import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { milestoneIsFresh, milestoneProgress, weekStreak } from '@/lib/milestones';

interface Summary { attended: number; this_month: number; last_attended_at: string | null; current_week: string; weeks: string[] }

/** The signed-in member's class count, weekly streak and distance to the next milestone. */
export function useAttendance() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['attendance-summary', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('member_attendance_summary');
      if (error) throw error;
      const summary = data as unknown as Summary;
      return {
        attended: summary.attended,
        thisMonth: summary.this_month,
        streak: weekStreak(summary.weeks, summary.current_week),
        attendedThisWeek: summary.weeks[0] === summary.current_week,
        celebrating: milestoneIsFresh(summary.attended, summary.last_attended_at),
        ...milestoneProgress(summary.attended),
      };
    },
  });
}
