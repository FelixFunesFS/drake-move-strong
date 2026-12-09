import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { isMilestone } from '@/lib/milestones';

export interface RosterFlags { firstTimers: number; healthNotes: number; milestones: number }

/** Who a coach should know about before class, as counts per class. Classes the account cannot run are simply absent. */
export function useRosterFlags(scheduleIds: string[]) {
  const ids = [...scheduleIds].sort();
  return useQuery({
    queryKey: ['roster-flags', ids],
    enabled: ids.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_roster_flags', { _schedule_ids: ids });
      if (error) throw error;
      return new Map<string, RosterFlags>((data ?? []).map(row => [row.schedule_id, {
        firstTimers: row.first_timers, healthNotes: row.health_notes, milestones: (row.class_numbers ?? []).filter(isMilestone).length,
      }]));
    },
  });
}
