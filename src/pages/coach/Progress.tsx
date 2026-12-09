import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Star, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { personName } from '@/lib/people';
import { addDaysToKey, formatStudioDate, studioDateKey, studioWeekStart } from '@/lib/studioTime';

const DEFAULT_WEEKLY_GOAL = 3;

/** How one of the coach's members is doing with their workout plan over the last 30 days. */
export default function CoachProgress() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const selected = params.get('member');
  const select = (id: string) => setParams(previous => { const next = new URLSearchParams(previous); next.set('member', id); return next; }, { replace: true });

  const members = useQuery({
    queryKey: ['coach-progress-members', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('member_workout_plans')
        .select('user_id,frequency_per_week,profiles!member_workout_plans_user_id_fkey!inner(id,first_name,last_name)')
        .eq('coach_id', user?.id)
        .eq('status', 'active')
        .is('archived_at', null);
      if (error) throw error;
      const byMember = new Map<string, { id: string; name: string; weeklyGoal: number }>();
      for (const plan of data ?? []) if (!byMember.has(plan.user_id)) byMember.set(plan.user_id, { id: plan.user_id, name: personName(plan.profiles, 'Unknown'), weeklyGoal: plan.frequency_per_week || DEFAULT_WEEKLY_GOAL });
      return [...byMember.values()];
    },
  });
  const member = members.data?.find(option => option.id === selected);

  const progress = useQuery({
    queryKey: ['coach-progress', user?.id, member?.id],
    enabled: Boolean(member),
    queryFn: async () => {
      const today = studioDateKey(new Date());
      const { data, error } = await supabase
        .from('workout_logs')
        .select('id,workout_date,completed_at,duration_minutes,rating,workout_templates(name)')
        .eq('user_id', member!.id)
        .gte('workout_date', addDaysToKey(today, -30))
        .order('workout_date', { ascending: false });
      if (error) throw error;
      const logs = (data ?? []).map(log => ({ id: log.id, day: log.workout_date, done: Boolean(log.completed_at), minutes: log.duration_minutes ?? 0, rating: log.rating, name: log.workout_templates?.name || 'Workout' }));
      const done = logs.filter(log => log.done);
      const weekStart = studioWeekStart(today);
      const ratings = done.filter(log => log.rating).map(log => log.rating as number);
      return {
        logs,
        total: done.length,
        thisWeek: done.filter(log => log.day >= weekStart && log.day <= addDaysToKey(weekStart, 6)).length,
        averageRating: ratings.length ? Math.round((ratings.reduce((sum, value) => sum + value, 0) / ratings.length) * 10) / 10 : null,
        minutes: done.reduce((sum, log) => sum + log.minutes, 0),
        lastSevenDays: Array.from({ length: 7 }, (_, index) => {
          const key = addDaysToKey(today, index - 6);
          return { day: formatStudioDate(key, { weekday: 'short' }), duration: done.filter(log => log.day === key).reduce((sum, log) => sum + log.minutes, 0) };
        }),
      };
    },
  });
  const stats = progress.data;
  const goal = member?.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;

  return (
    <>
      <SEO title="Member Progress" description="Track your members' workout progress." />
      <div className="space-y-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="font-hero text-3xl uppercase md:text-4xl">Member Progress</h1>
            <p className="mt-1 text-muted-foreground">Workout completion and how sessions felt, last 30 days</p>
          </div>
          <Select value={member?.id ?? ''} onValueChange={select} disabled={!members.data?.length}>
            <SelectTrigger className="w-full md:w-[250px]" aria-label="Member"><SelectValue placeholder={members.isLoading ? 'Loading members…' : 'Select a member'} /></SelectTrigger>
            <SelectContent>{(members.data ?? []).map(option => <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        {(members.isError || progress.isError) && (
          <div role="alert" className="space-y-3"><p className="text-destructive">Progress could not be loaded. Check your connection and try again.</p><Button variant="outline" onClick={() => void (members.isError ? members.refetch() : progress.refetch())}>Try again</Button></div>
        )}
        {(members.isLoading || progress.isLoading) && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading progress" /></div>}
        {members.data && !member && (
          <Card className="shadow-card">
            <CardContent className="py-12 text-center">
              <TrendingUp className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden />
              <p className="text-muted-foreground">{members.data.length ? 'Select a member to view their progress' : 'Members appear here when you assign them a workout plan.'}</p>
            </CardContent>
          </Card>
        )}

        {stats && (
          <>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border md:grid-cols-4">
              {[
                { label: 'Workouts done', value: stats.total },
                { label: 'This week', value: `${stats.thisWeek}/${goal}` },
                { label: 'Average rating', value: stats.averageRating ?? '–' },
                { label: 'Minutes trained', value: stats.minutes },
              ].map(item => (
                <div key={item.label} className="bg-card p-4 text-foreground">
                  <dt className="app-kicker">{item.label}</dt>
                  <dd className="mt-1 font-hero text-3xl tabular-nums">{item.value}</dd>
                </div>
              ))}
            </dl>

            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="font-hero text-xl uppercase">Weekly goal</CardTitle>
                <CardDescription>{stats.thisWeek} of {goal} workouts completed this week</CardDescription>
              </CardHeader>
              <CardContent><Progress value={Math.min(100, (stats.thisWeek / goal) * 100)} className="h-3" aria-label="Weekly goal progress" /></CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="font-hero text-xl uppercase">Last 7 days</CardTitle>
                <CardDescription>Minutes trained each day</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[200px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.lastSevenDays}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis dataKey="day" className="text-sm" />
                      <YAxis className="text-sm" allowDecimals={false} />
                      <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--background))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} formatter={(value: number) => [`${value} min`, 'Duration']} />
                      <Bar dataKey="duration" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="shadow-card">
              <CardHeader>
                <CardTitle className="font-hero text-xl uppercase">Recent workouts</CardTitle>
                <CardDescription>Last 30 days of activity</CardDescription>
              </CardHeader>
              <CardContent>
                {stats.logs.length === 0 ? <p className="py-4 text-center text-muted-foreground">No workouts logged yet</p> : (
                  <ul className="divide-y">
                    {stats.logs.slice(0, 10).map(log => (
                      <li key={log.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
                        <div className="min-w-0">
                          <p className="break-words font-medium">{log.name}</p>
                          <p className="text-sm text-muted-foreground">{formatStudioDate(log.day, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          {log.minutes > 0 && <span className="text-sm text-muted-foreground">{log.minutes} min</span>}
                          {log.rating ? <span className="flex items-center gap-1 text-sm tabular-nums" aria-label={`Rated ${log.rating} out of 5`}><Star className="h-3.5 w-3.5 fill-current text-accent" aria-hidden />{log.rating}/5</span> : null}
                          <Badge variant={log.done ? 'success' : 'outline'}>{log.done ? 'Completed' : 'Scheduled'}</Badge>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </>
  );
}
