import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, ChevronRight, ClipboardList, MapPin, Monitor, Star, Users } from 'lucide-react';
import CoachLayout from '@/components/coach/CoachLayout';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useClassPlans } from '@/hooks/useWorkouts';
import { supabase } from '@/integrations/supabase/client';
import { runsSession } from '@/lib/sessionStaff';
import { formatClassDay, formatClassDayLong, formatClassStart, formatClassTime, studioDateKey } from '@/lib/studioTime';

interface Session {
  id: string; start_time: string; end_time: string; capacity: number; booked_count: number | null; coach_id: string | null;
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
      const { data, error } = await supabase
        .from('class_schedules')
        .select('id,start_time,end_time,capacity,booked_count,coach_id,classes!inner(coach_id,is_online,class_types!inner(name))')
        .eq('status', 'scheduled')
        .gte('end_time', new Date().toISOString())
        .lte('start_time', new Date(Date.now() + 7 * 86_400_000).toISOString())
        .order('start_time')
        .limit(120);
      if (error) throw error;
      // Same rule as the class list: a coach's own sessions (substitutes included); admins see every session.
      return ((data ?? []) as unknown as Session[]).filter(session => runsSession(session, user!.id, isAdmin));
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
      const [members, workouts, logs] = await Promise.all([
        supabase.from('member_workout_plans').select('user_id', { count: 'exact', head: true }).eq('coach_id', user!.id).eq('status', 'active'),
        supabase.from('workout_templates').select('id', { count: 'exact', head: true }).eq('coach_id', user!.id).neq('status', 'archived'),
        supabase.from('workout_logs')
          .select('id,completed_at,rating,workout_templates(name),profiles!inner(first_name,last_name),member_workout_plans!inner(coach_id)')
          .eq('member_workout_plans.coach_id', user!.id)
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
  const [next, ...later] = sessions.data ?? [];
  const todayCount = (sessions.data ?? []).filter(session => studioDateKey(session.start_time) === todayKey).length;
  const nextPlan = next ? plans.data?.get(next.id) : undefined;
  const where = (session: Session) => (session.classes.is_online ? 'Zoom' : 'Studio');

  return (
    <>
      <SEO title="Coach Dashboard" description="Your next class, this week's sessions and your class counts." />
      <CoachLayout>
        <div className="space-y-6">
          <div>
            <h1 className="font-hero text-3xl uppercase md:text-4xl">Today</h1>
            <p className="mt-1 text-muted-foreground">
              {formatClassDayLong(new Date())}
              {sessions.data ? ` · ${todayCount === 0 ? 'no classes left today' : `${todayCount} class${todayCount === 1 ? '' : 'es'} left today`}` : ''}
            </p>
          </div>

          <section aria-label="Next class" className="rounded-2xl bg-drake-dark p-5 text-white shadow-card md:p-7">
            {sessions.isLoading && <div className="space-y-3"><Skeleton className="h-4 w-28 bg-white/10" /><Skeleton className="h-8 w-64 max-w-full bg-white/10" /><Skeleton className="h-4 w-56 max-w-full bg-white/10" /></div>}
            {sessions.isError && <p role="alert" className="text-white/80">Your classes could not be loaded. Check your connection and reload the page.</p>}
            {sessions.data && !next && (
              <>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-drake-gold">Next class</p>
                <h2 className="mt-2 font-hero text-2xl uppercase">Nothing in the next 7 days</h2>
                <p className="mt-1 max-w-prose text-white/75">Classes appear here once an admin links your coach account to your name under Schedule → Instructors.</p>
                <Button variant="outline" className="mt-5 h-12 border-white/25 bg-transparent text-white hover:bg-white/10 hover:text-white" asChild><Link to="/coach/templates">Open workouts</Link></Button>
              </>
            )}
            {next && (
              <>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-drake-gold">
                  {Date.parse(next.start_time) <= now ? 'Happening now' : studioDateKey(next.start_time) === todayKey ? 'Next class today' : 'Next class'}
                </p>
                <h2 className="mt-2 text-balance font-hero text-2xl uppercase leading-tight md:text-3xl">{next.classes.class_types.name}</h2>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-white/80">
                  <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" aria-hidden />{formatClassStart(next.start_time)} ET</span>
                  <span className="flex items-center gap-1.5">{next.classes.is_online ? <Monitor className="h-4 w-4" aria-hidden /> : <MapPin className="h-4 w-4" aria-hidden />}{where(next)}</span>
                  <span className="flex items-center gap-1.5"><Users className="h-4 w-4" aria-hidden />{next.booked_count ?? 0}/{next.capacity} booked</span>
                </p>
                <p className="mt-3 flex items-center gap-1.5 text-sm text-white/80">
                  <ClipboardList className="h-4 w-4 shrink-0" aria-hidden />
                  {nextPlan ? <span>Planned workout: <span className="font-semibold text-white">{nextPlan.title}</span></span> : 'No workout planned yet'}
                </p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button variant="gold" className="h-12 px-5" asChild><Link to={`/coach/classes?active=${next.id}`}>Roster and check-in</Link></Button>
                  <Button variant="outline" className="h-12 border-white/25 bg-transparent px-5 text-white hover:bg-white/10 hover:text-white" asChild><Link to="/coach/templates">Workouts</Link></Button>
                </div>
              </>
            )}
          </section>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="shadow-card">
              <CardHeader className="flex flex-row items-start justify-between gap-2">
                <div>
                  <CardTitle className="font-hero text-xl uppercase">Coming up</CardTitle>
                  <CardDescription>{isAdmin ? 'Every class in the next 7 days' : 'Your classes in the next 7 days'}</CardDescription>
                </div>
                <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" asChild><Link to="/coach/classes">All classes<ChevronRight className="ml-1 h-4 w-4" aria-hidden /></Link></Button>
              </CardHeader>
              <CardContent>
                {sessions.isLoading && <div className="space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /></div>}
                {sessions.isError && failed('Your classes')}
                {sessions.data && later.length === 0 && <p className="py-4 text-center text-muted-foreground">{next ? 'Nothing else is scheduled this week.' : 'No classes scheduled.'}</p>}
                <ul className="divide-y">
                  {later.slice(0, 6).map(session => (
                    <li key={session.id}>
                      <Link to={`/coach/classes?active=${session.id}`} className="flex min-h-14 items-center justify-between gap-3 rounded-md py-2 hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="min-w-0">
                          <span className="block truncate font-medium">{session.classes.class_types.name}</span>
                          <span className="block text-sm text-muted-foreground">
                            {studioDateKey(session.start_time) === todayKey ? 'Today' : formatClassDay(session.start_time)} · {formatClassTime(session.start_time)} ET · {where(session)}
                            {plans.data?.has(session.id) ? ' · workout planned' : ''}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">{session.booked_count ?? 0}/{session.capacity}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="font-hero text-xl uppercase">My classes</CardTitle>
                <CardDescription>Classes assigned to your coach account. Cancelled classes are left out.</CardDescription>
              </CardHeader>
              <CardContent>
                {summary.isLoading && <div className="space-y-3"><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /><Skeleton className="h-8 w-full" /></div>}
                {summary.isError && failed('Your class counts')}
                {summary.data && (
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-muted-foreground">
                        <th scope="col" className="pb-2 font-normal"><span className="sr-only">Measure</span></th>
                        <th scope="col" className="pb-2 text-right font-normal">This month</th>
                        <th scope="col" className="pb-2 text-right font-normal">Last month</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {SUMMARY_ROWS.map(row => (
                        <tr key={row.key}>
                          <th scope="row" className="py-3 text-left font-medium">{row.label}</th>
                          <td className="py-3 text-right font-hero text-2xl tabular-nums">{summary.data.this_month[row.key]}</td>
                          <td className="py-3 text-right font-hero text-2xl tabular-nums text-muted-foreground">{summary.data.last_month[row.key]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </CardContent>
            </Card>
          </div>

          <Card className="shadow-card">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle className="font-hero text-xl uppercase">Member training</CardTitle>
                <CardDescription>Members following a workout plan you assigned</CardDescription>
              </div>
              <Button variant="ghost" size="sm" className="shrink-0 whitespace-nowrap" asChild><Link to="/coach/progress">Progress<ChevronRight className="ml-1 h-4 w-4" aria-hidden /></Link></Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {training.isLoading && <Skeleton className="h-16 w-full" />}
              {training.isError && failed('Member training')}
              {training.data && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Link to="/coach/members" className="rounded-xl bg-muted p-4 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
                      <span className="block font-hero text-3xl tabular-nums">{training.data.members}</span>
                      <span className="text-sm text-muted-foreground">Members with a plan</span>
                    </Link>
                    <Link to="/coach/templates" className="rounded-xl bg-muted p-4 transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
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
                            {log.rating ? <span className="flex items-center justify-end gap-1"><Star className="h-3.5 w-3.5 fill-drake-gold text-drake-gold" aria-hidden />{log.rating} of 5</span> : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </CoachLayout>
    </>
  );
}
