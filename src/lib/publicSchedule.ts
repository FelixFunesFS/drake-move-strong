import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { addDaysToKey, studioDateKey, studioTimeKey, studioToUtc } from './studioTime';

/** One class on the public schedule, whichever system it comes from. `native_id` is set when it is bookable in the member app. */
export type PublicScheduleClass = Tables<'punchpass_schedule'> & { native_id?: string };
export type PublicScheduleSource = 'punchpass' | 'native';

let cachedSource: { at: number; value: Promise<PublicScheduleSource> } | null = null;

/** The owner's cutover switch: PunchPass until the native schedule is turned on. */
export function getPublicScheduleSource(): Promise<PublicScheduleSource> {
  if (!cachedSource || Date.now() - cachedSource.at > 60_000) {
    cachedSource = {
      at: Date.now(),
      // Studio settings are private; this function exposes only which schedule the public site should show.
      value: Promise.resolve(supabase.rpc('public_schedule_source'))
        .then(({ data }) => (data === 'native' ? 'native' : 'punchpass') as PublicScheduleSource)
        .catch(() => 'punchpass' as PublicScheduleSource),
    };
  }
  return cachedSource.value;
}

export async function fetchPublicSchedule(fromDate: string, toDate: string, options: { studioOnly?: boolean } = {}): Promise<PublicScheduleClass[]> {
  if ((await getPublicScheduleSource()) === 'native') {
    const { data, error } = await supabase
      .from('class_schedules')
      .select('id,start_time,end_time,capacity,booked_count,instructor_name,created_at,classes!inner(is_online,location,class_types!inner(name))')
      .eq('status', 'scheduled')
      .gte('start_time', studioToUtc(fromDate, '00:00').toISOString())
      .lt('start_time', studioToUtc(addDaysToKey(toDate, 1), '00:00').toISOString())
      .order('start_time');
    if (error) throw error;
    return (data ?? [])
      .map(row => {
        const cls = row.classes as unknown as { is_online: boolean | null; location: string | null; class_types: { name: string } };
        return {
          id: row.id, native_id: row.id, class_name: cls.class_types.name,
          class_date: studioDateKey(row.start_time), start_time: `${studioTimeKey(row.start_time)}:00`, end_time: `${studioTimeKey(row.end_time)}:00`,
          duration_minutes: Math.round((new Date(row.end_time).getTime() - new Date(row.start_time).getTime()) / 60_000),
          location: cls.location, instructor: row.instructor_name, is_online: Boolean(cls.is_online),
          spots_total: row.capacity, spots_remaining: Math.max(0, row.capacity - (row.booked_count ?? 0)),
          punchpass_url: null, raw_time_string: null, last_synced_at: null, created_at: row.created_at,
        } satisfies PublicScheduleClass;
      })
      .filter(row => !options.studioOnly || !row.is_online);
  }
  let query = supabase.from('punchpass_schedule').select('*').gte('class_date', fromDate).lte('class_date', toDate).order('class_date').order('start_time');
  if (options.studioOnly) query = query.eq('is_online', false);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}
