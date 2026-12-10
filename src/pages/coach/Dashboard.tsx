import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, ChevronRight, ClipboardList, MapPin, Monitor, MonitorPlay, Star } from 'lucide-react';
import { RosterFlagChips } from '@/components/coach/RosterFlagChips';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useRosterFlags } from '@/hooks/useRosterFlags';
import { useActiveDisplays, useClassPlans } from '@/hooks/useWorkouts';
import { supabase } from '@/integrations/supabase/client';
import { groupHybridClasses, slotWorkoutSession } from '@/lib/hybridClasses';
import { rosterPath, runsSession } from '@/lib/sessionStaff';
import { formatClassDay, formatClassDayLong, formatClassStart, formatClassTime, studioDateKey } from '@/lib/studioTime';

interface Session {
  id: string; start_time: string; end_time: string; capacity: number; booked_count: number | null; instructor_name: string | null; coach_id: string | null;
  classes: { coach_id: string | null; is_online: boolean | null; class_types: { name: string } };
}
interface Period { classes: number; covered: number; checked_in: number }
interface Summary { this_month: Period; last_month: Period; upcoming: number }
const SUMMARY_ROWS: { key: keyof Period; label: string }[] = [
  { key: 'classes', label: 'Classes taught' },
  { key: 'covered', label: 'Covered for another coach' },
  { key: 'checked_in', label: 'Members checked in' },
];

const failed = (what: string) => <p role="alert" className="text-sm text-destructive">{what} could not be loaded. Check your connection and reload the page.</p>;

export default function CoachDashboard() {
  const { user, isAdmin } = useAuth();
  const plans = useClassPlans();

  const sessions = useQuery({
    queryKey: ['coach-dashboard-sessions', user?.id, isAdmin],
    enabled: Boolean(user?.id),
    refetchInterval: 60_000,
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('class_schedules')
        .select('id,start_time,end_time,capacity,booked_count,instructor_name,coach_id,classes!inner(coach_id,is_online,class_types!inner(name))')
        .eq('status', 'scheduled')
        .gte('end_time', new Date().toISOString())
        .lte('start_time', new Date(Date.now() + 7 * 86_400_000).toISOString())
        .order('start_time')
        .limit(120);
      if (error) throw error;
      // Same rule as the class list: a coach's own sessions (substitutes included); admins see every session.
      return ((data ?? []) as unknown as Session[]).filter(session => runsSession(session, user.id, isAdmin));
    },
  });

  const summary = useQuery({
    queryKey: ['coach-class-summary', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('coach_class_summary');
      if (error) throw error;
      return data as unknown as Summary;
    },
  });

  const training = useQuery({
    queryKey: ['coach-dashboard-training', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      if (!user) return { members: 0, workouts: 0, logs: [] };
      const [members, workouts, logs] = await Promise.all([
        supabase.from('member_workout_plans').select('user_id', { count: 'exact', head: true }).eq('coach_id', user.id).eq('status', 'active').is('archived_at', null),
        supabase.from('workout_templates').select('id', { count: 'exact', head: true }).eq('coach_id', user.id).neq('status', 'archived'),
        supabase.from('workout_logs')
          .select('id,completed_at,rating,workout_templates(name),profiles!inner(first_name,last_name),member_workout_plans!inner(coach_id)')
          .eq('member_workout_plans.coach_id', user.id)
          .is('member_workout_plans.archived_at', null)
          .not('completed_at', 'is', null)
          .order('completed_at', { ascending: false })
          .limit(5),
      ]);
      const error = members.error ?? workouts.error ?? logs.error;
      if (error) throw error;
      return {
        members: members.count ?? 0,
        workouts: workouts.count ?? 0,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- joined row
        logs: (logs.data ?? []).map((row: any) => ({
          id: row.id as string, completedAt: row.completed_at as string, rating: row.rating as number | null,
          member: [row.profiles?.first_name, row.profiles?.last_name].filter(Boolean).join(' ') || 'Member',
          workout: (row.workout_templates?.name as string | undefined) ?? 'Workout',
        })),
      };
    },
  });

  const now = Date.now();
  const todayKey = studioDateKey(new Date());
  const [nextSlot, ...later] = groupHybridClasses(sessions.data ?? []);
  const next = nextSlot?.primary;
  const todayCount = groupHybridClasses(sessions.data ?? []).filter(slot => studioDateKey(slot.primary.start_time) === todayKey).length;
  const flags = useRosterFlags(nextSlot?.sessions.map(session => session.id) ?? []);
  const displays = useActiveDisplays();
  const workoutSession = nextSlot ? slotWorkoutSession(nextSlot, displays.data, plans.data) : undefined;
  const nextPlan = workoutSession ? plans.data?.get(workoutSession.id) : undefined;
  const live = workoutSession ? displays.data?.get(workoutSession.id) : undefined;
  const where = (session: Session) => (session.classes.is_online ? 'Zoom' : 'Studio');
  const workoutConflict = nextSlot && (new Set(nextSlot.sessions.map(s => plans.data?.get(s.id)?.templateId).filter(Boolean)).size > 1 || nextSlot.sessions.filter(s => displays.data?.has(s.id)).length > 1);

  return (
    <>
      <SEO title="Coach Dashboard" description="Your next class, this week's sessions and your class counts." />
      <div className="space-y-6">
        <div>
          <h1 className="font-hero text-3xl uppercase md:text-4xl">Today</h1>
          <p className="mt-1 text-muted-foreground">
            {formatClassDayLong(new Date())}
            {sessions.data ? ` · ${todayCount === 0 ? 'no classes left today' : `${todayCount} class${todayCount === 1 ? '' : 'es'} left today`}` : ''}
          </p>
        </div>

        <Tabs defaultValue="schedule">
          <TabsList aria-label="Coach home views" className="grid h-auto w-full grid-cols-2">
            <TabsTrigger value="schedule" className="min-h-11">Schedule</TabsTrigger>
            <TabsTrigger value="activity" className="min-h-11">Activity & logs</TabsTrigger>
          </TabsList>
          <TabsContent value="schedule" className="mt-5 space-y-5">
        <section aria-label="Next class" className="rounded-xl border-l-4 border-accent bg-card p-5 text-foreground md:p-7">
          {sessions.isLoading && <div className="space-y-3"><Skeleton className="h-4 w-28" /><Skeleton className="h-8 w-64 max-w-full" /><Skeleton className="h-4 w-56 max-w-full" /></div>}
          {sessions.isError && <p role="alert" className="text-muted-foreground">Your classes could not be loaded. Check your connection and reload the page.</p>}
          {sessions.data && !next && (
            <>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-focal-strong">Next class</p>
              <h2 className="mt-2 font-hero text-2xl uppercase">Nothing in the next 7 days</h2>
              <p className="mt-1 max-w-prose text-muted-foreground">Classes appear here once an admin links your coach account to your name under Schedule → Instructors.</p>
              <Button variant="outline" className="mt-5 h-12" asChild><Link to="/coach/templates">Open workouts</Link></Button>
            </>
          )}
          {next && (
            <>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-focal-strong">
                {Date.parse(next.start_time) <= now ? 'Happening now' : studioDateKey(next.start_time) === todayKey ? 'Next class today' : 'Next class'}
              </p>
              <h2 className="mt-2 text-balance font-hero text-2xl uppercase leading-tight md:text-3xl">{next.classes.class_types.name}</h2>
              <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
                <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" aria-hidden />{formatClassStart(next.start_time)} ET</span>
                {nextSlot?.sessions.map(lane => <span key={lane.id} className="flex items-center gap-1.5">{lane.classes.is_online ? <Monitor className="h-4 w-4" aria-hidden /> : <MapPin className="h-4 w-4" aria-hidden />}{where(lane)} · {lane.booked_count ?? 0}/{lane.capacity} booked</span>)}
              </p>
              {nextSlot?.sessions.map(lane => <div key={lane.id} className="mt-2"><RosterFlagChips flags={flags.data?.get(lane.id)} />{(flags.data?.get(lane.id)?.firstTimers ?? 0) + (flags.data?.get(lane.id)?.healthNotes ?? 0) + (flags.data?.get(lane.id)?.milestones ?? 0) > 0 && <p className="text-xs text-muted-foreground">{where(lane)}</p>}</div>)}
              <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
                <ClipboardList className="h-4 w-4 shrink-0" aria-hidden />
                {workoutConflict ? 'Different workouts by audience' : nextPlan ? <span>Planned workout: <span className="font-semibold text-foreground">{nextPlan.title}</span></span> : 'No workout planned yet'}
              </p>
              <div className="mt-5 grid gap-2 sm:flex sm:flex-wrap">
                <Button variant="gold" className="h-12 w-full px-5 sm:w-auto" asChild><Link to={rosterPath(next.id, next.start_time)}>Roster and check-in</Link></Button>
                {!workoutConflict && <Button variant="outline" className="h-12 w-full px-5 sm:w-auto" asChild>
                  {live
                    ? <Link to={`/coach/remote/${live.id}`}><MonitorPlay className="h-4 w-4" aria-hidden />Workout remote</Link>
                    : <Link to={`${rosterPath(next.id, next.start_time)}&present=${workoutSession?.id ?? next.id}`}><MonitorPlay className="h-4 w-4" aria-hidden />Present workout</Link>}
                </Button>}
              </div>
            </>
          )}
        </section>


          <section className="space-y-3 border-t border-border/60 pt-5">
            <div className="flex flex-row items-start justify-between gap-2">
              <div>
                <h2 className="font-hero text-xl uppercase">Coming up</h2>
                <p className="text-sm text-muted-foreground">{isAdmin ? 'Every class in the next 7 days' : 'Your classes in the next 7 days'}</p>
              </div>
              <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" asChild><Link to="/coach/classes">All classes<ChevronRight className="ml-1 h-4 w-4" aria-hidden /></Link></Button>
            </div>
            <div>
              {sessions.isLoading && <div className="space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>}
              {sessions.isError && failed('Your classes')}
              {sessions.data && later.length === 0 && <p className="py-4 text-center text-muted-foreground">{next ? 'Nothing else is scheduled this week.' : 'No classes scheduled.'}</p>}
              <ul className="divide-y">
                {later.slice(0, 6).map(slot => (
                  <li key={slot.id}>
                    <Link to={rosterPath(slot.id, slot.primary.start_time)} className="flex min-h-14 flex-col justify-center gap-1 rounded-md py-3 hover:bg-highlight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="break-words font-medium">{slot.title}</span>
                      <span className="text-sm text-muted-foreground">{studioDateKey(slot.primary.start_time) === todayKey ? 'Today' : formatClassDay(slot.primary.start_time)} · {formatClassTime(slot.primary.start_time)} ET</span>
                      <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm tabular-nums text-muted-foreground">{slot.sessions.map(lane => <span key={lane.id}>{where(lane)} {lane.booked_count ?? 0}/{lane.capacity}{plans.data?.has(lane.id) ? ' · workout planned' : ''}</span>)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          </TabsContent>
          <TabsContent value="activity" className="mt-5 grid gap-6 xl:grid-cols-2">
          <section className="space-y-3">
            <div>
              <h2 className="font-hero text-xl uppercase">My classes</h2>
              <p className="text-sm text-muted-foreground">Classes assigned to your coach account. Cancelled classes are left out.</p>
            </div>
            <div>
              {summary.isLoading && <div className="space-y-3"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>}
              {summary.isError && failed('Your class counts')}
              {summary.data && (
                <div className="text-sm">
                  <div aria-hidden="true" className="grid grid-cols-[minmax(0,1fr)_4rem_4rem] gap-2 pb-2 text-right text-xs text-muted-foreground sm:grid-cols-[minmax(0,1fr)_6rem_6rem] sm:text-sm">
                    <span className="text-left">Measure</span><span>This month</span><span>Last month</span>
                  </div>
                  <dl className="divide-y">
                    {SUMMARY_ROWS.map(row => (
                      <div key={row.key} className="grid grid-cols-[minmax(0,1fr)_4rem_4rem] items-center gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_6rem_6rem]">
                        <dt className="min-w-0 font-medium">{row.label}</dt>
                        <dd className="text-right font-hero text-2xl tabular-nums"><span className="sr-only">This month: </span>{summary.data.this_month[row.key]}</dd>
                        <dd className="text-right font-hero text-2xl tabular-nums text-muted-foreground"><span className="sr-only">Last month: </span>{summary.data.last_month[row.key]}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          </section>
        <section className="space-y-3">
          <div className="flex flex-row items-start justify-between gap-2">
            <div>
              <h2 className="font-hero text-xl uppercase">Member training</h2>
              <p className="text-sm text-muted-foreground">Members following a workout plan you assigned</p>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" asChild><Link to="/coach/progress">Progress<ChevronRight className="ml-1 h-4 w-4" aria-hidden /></Link></Button>
          </div>
          <div className="space-y-4">
            {training.isLoading && <Skeleton className="h-16 w-full" />}
            {training.isError && failed('Member training')}
            {training.data && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <Link to="/coach/members" className="rounded-xl bg-muted/60 p-4 transition-[background-color,transform] duration-100 active:scale-[0.98] hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
                    <span className="block font-hero text-3xl tabular-nums">{training.data.members}</span>
                    <span className="text-sm text-muted-foreground">Members with a plan</span>
                  </Link>
                  <Link to="/coach/templates" className="rounded-xl bg-muted/60 p-4 transition-[background-color,transform] duration-100 active:scale-[0.98] hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
                    <span className="block font-hero text-3xl tabular-nums">{training.data.workouts}</span>
                    <span className="text-sm text-muted-foreground">Workouts you built</span>
                  </Link>
                </div>
                {training.data.logs.length === 0 ? <p className="text-sm text-muted-foreground">No member has logged a workout yet.</p> : (
                  <ul className="divide-y">
                    {training.data.logs.map(log => (
                      <li key={log.id} className="flex items-center justify-between gap-3 py-2.5">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{log.member}</span>
                          <span className="block truncate text-sm text-muted-foreground">{log.workout}</span>
                        </span>
                        <span className="shrink-0 text-right text-sm text-muted-foreground">
                          {formatClassDay(log.completedAt)}
                          {log.rating ? <span className="flex items-center justify-end gap-1"><Star className="h-3.5 w-3.5 fill-focal-strong text-focal-strong" aria-hidden />{log.rating} of 5</span> : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </section>
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
