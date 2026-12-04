import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, CheckCircle2, ClipboardList, DollarSign, HeartPulse, Loader2, MapPin, Monitor, MonitorPlay, Sparkles, Undo2, UserX, Users } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import CoachLayout from '@/components/coach/CoachLayout';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { PlanWorkoutDialog } from '@/components/workouts/PlanWorkoutDialog';
import { PresentDialog } from '@/components/workouts/PresentDialog';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useClassPlans } from '@/hooks/useWorkouts';
import { supabase } from '@/integrations/supabase/client';
import { flushQueuedMessages } from '@/lib/messagingClient';
import { runsSession } from '@/lib/sessionStaff';
import { formatClassDay, formatClassDayLong, formatClassTime, studioDateKey } from '@/lib/studioTime';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { isTimeoutError, withTimeout } from '@/lib/withTimeout';

interface Session {
  id: string; start_time: string; end_time: string; capacity: number; booked_count: number | null; status: string | null;
  instructor_name: string | null; coach_id: string | null; cancellation_reason: string | null;
  classes: { coach_id: string | null; is_online: boolean | null; location: string | null; class_types: { name: string } };
}
interface RosterEntry { booking_id: string; name: string; status: string; checked_in: boolean; first_class: boolean; has_health_notes: boolean }
interface Roster { bookings: RosterEntry[]; waitlist: { waitlist_id: string; position: number; name: string }[] }
type AttendanceState = 'checked_in' | 'no_show' | 'reset';

function SessionRoster({ session, started, isAdmin }: { session: Session; started: boolean; isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const roster = useQuery({
    queryKey: ['staff-roster', session.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_class_roster', { _schedule_id: session.id });
      if (error) throw error;
      return data as unknown as Roster;
    },
  });
  const mark = useMutation({
    mutationFn: async (changes: { bookingId: string; state: AttendanceState }[]) => {
      for (const change of changes) {
        const { error } = await withTimeout(supabase.rpc('set_booking_attendance', { _booking_id: change.bookingId, _state: change.state, _method: 'coach' }));
        if (error) throw error;
      }
      return changes.length;
    },
    onSuccess: count => { toast.success(count > 1 ? `${count} members checked in` : 'Attendance saved'); },
    onError: (error: Error, variables) => {
      if (isTimeoutError(error)) toast.error(error.message, { action: { label: 'Retry', onClick: () => mark.mutate(variables) } });
      else toast.error(error.message);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['staff-roster', session.id] }),
  });

  if (roster.isLoading) return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" aria-label="Loading roster" /></div>;
  if (roster.isError) return <p role="alert" className="py-4 text-sm text-destructive">{(roster.error as Error).message}</p>;
  const entries = roster.data?.bookings ?? [];
  const pending = entries.filter(entry => entry.status === 'confirmed');

  return (
    <div className="mt-4 space-y-3 border-t pt-4">
      {entries.length === 0 ? <p className="text-sm text-muted-foreground">No members booked for this class yet.</p> : (
        <>
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{entries.filter(entry => entry.checked_in).length} of {entries.length} checked in</p>
            <div className="flex items-center gap-2">
              {isAdmin && (
                <Button size="sm" variant="ghost" asChild>
                  <Link to="/admin/reports"><DollarSign className="h-3.5 w-3.5 mr-1" />Class revenue</Link>
                </Button>
              )}
              {pending.length > 1 && <Button size="sm" variant="outline" disabled={!online || mark.isPending} title={!online ? "You're offline" : undefined} onClick={() => mark.mutate(pending.map(entry => ({ bookingId: entry.booking_id, state: 'checked_in' as const })))}>Check in all {pending.length}</Button>}
            </div>
          </div>
          <ul className="divide-y">
            {entries.map(entry => (
              <li key={entry.booking_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{entry.name}</span>
                  {entry.first_class && <Badge variant="secondary" className="gap-1"><Sparkles className="h-3 w-3" />First class</Badge>}
                  {entry.has_health_notes && <Badge variant="outline" className="gap-1"><HeartPulse className="h-3 w-3" />Health note on file</Badge>}
                  {entry.status === 'no_show' && <Badge variant="destructive">No-show</Badge>}
                </div>
                <div className="flex gap-2">
                  {isAdmin && (
                    <Button size="sm" variant="ghost" asChild>
                      <Link to="/admin/members">Billing</Link>
                    </Button>
                  )}
                  {entry.checked_in || entry.status === 'no_show' ? (
                    <Button size="sm" variant="ghost" disabled={!online || mark.isPending} title={!online ? "You're offline" : undefined} onClick={() => mark.mutate([{ bookingId: entry.booking_id, state: 'reset' }])}><Undo2 className="h-4 w-4" />{entry.checked_in ? 'Checked in · Undo' : 'Undo'}</Button>
                  ) : (
                    <>
                      <Button size="sm" disabled={!online || mark.isPending} title={!online ? "You're offline" : undefined} onClick={() => mark.mutate([{ bookingId: entry.booking_id, state: 'checked_in' }])}><CheckCircle2 className="h-4 w-4" />{!online ? 'Offline' : 'Check in'}</Button>
                      {started && <Button size="sm" variant="outline" disabled={!online || mark.isPending} title={!online ? "You're offline" : undefined} onClick={() => mark.mutate([{ bookingId: entry.booking_id, state: 'no_show' }])}><UserX className="h-4 w-4" />No-show</Button>}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {(roster.data?.waitlist.length ?? 0) > 0 && (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p className="font-medium">Waitlist</p>
          <ol className="mt-1 list-inside list-decimal text-muted-foreground">{roster.data!.waitlist.map(entry => <li key={entry.waitlist_id}>{entry.name}</li>)}</ol>
        </div>
      )}
    </div>
  );
}

export default function CoachClasses() {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'recent' ? 'recent' : 'upcoming';
  const [openId, setOpenId] = useState<string | null>(() => params.get('active'));
  const [cancelTarget, setCancelTarget] = useState<Session | null>(null);
  const [reason, setReason] = useState('');
  const [presentFor, setPresentFor] = useState<string | null>(null);
  const [planFor, setPlanFor] = useState<Session | null>(null);
  const plans = useClassPlans();

  // Workouts currently loaded on the studio screen, by class.
  const displays = useQuery({
    queryKey: ['display-active'],
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('display_sessions').select('id,schedule_id,title').neq('status', 'ended').not('schedule_id', 'is', null);
      if (error) throw error;
      return new Map((data ?? []).map(row => [row.schedule_id as string, row]));
    },
  });

  const sessions = useQuery({
    queryKey: ['coach-sessions', user?.id, isAdmin],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('class_schedules')
        .select('id,start_time,end_time,capacity,booked_count,status,instructor_name,coach_id,cancellation_reason,classes!inner(coach_id,is_online,location,class_types!inner(name))')
        .gte('start_time', new Date(Date.now() - 7 * 86_400_000).toISOString())
        .lte('start_time', new Date(Date.now() + 21 * 86_400_000).toISOString())
        .in('status', ['scheduled', 'cancelled'])
        .order('start_time');
      if (error) throw error;
      // Coaches see the sessions assigned to them; admins see every session.
      return ((data ?? []) as unknown as Session[]).filter(session => runsSession(session, user!.id, isAdmin));
    },
  });

  const cancelClass = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('cancel_class_session', { _schedule_id: cancelTarget!.id, _reason: reason });
      if (error) throw error;
      return data as { cancelled_bookings: number; refunded_credits: number };
    },
    onSuccess: result => {
      toast.success(`Class cancelled. ${result.cancelled_bookings} member${result.cancelled_bookings === 1 ? '' : 's'} notified, ${result.refunded_credits} credit${result.refunded_credits === 1 ? '' : 's'} returned.`);
      setCancelTarget(null); setReason('');
      flushQueuedMessages();
      void queryClient.invalidateQueries({ queryKey: ['coach-sessions'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const now = Date.now();
  const shown = (sessions.data ?? []).filter(session => view === 'upcoming' ? new Date(session.end_time).getTime() >= now : new Date(session.end_time).getTime() < now);
  const ordered = view === 'recent' ? [...shown].reverse() : shown;
  const days = ordered.reduce<Record<string, Session[]>>((groups, session) => { (groups[studioDateKey(session.start_time)] ??= []).push(session); return groups; }, {});

  return (
    <>
      <SEO title="My Classes" description="Class rosters and check-in for Drake Fitness coaches." />
      <CoachLayout>
        <Tabs className="space-y-6" value={view} onValueChange={value => setParams(previous => { const next = new URLSearchParams(previous); next.set('view', value); return next; })}>
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="font-hero text-3xl uppercase md:text-4xl">{isAdmin ? 'All Classes' : 'My Classes'}</h1>
              <p className="mt-1 text-muted-foreground">Check members in, put the workout on the studio screen, mark no-shows, or cancel a class.</p>
            </div>
            <TabsList><TabsTrigger value="upcoming">Upcoming</TabsTrigger><TabsTrigger value="recent">Past 7 days</TabsTrigger></TabsList>
          </div>
          <TabsContent value={view} className="mt-0 space-y-6">

          {sessions.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading classes" /></div>}
          {sessions.isError && <p role="alert" className="text-destructive">{(sessions.error as Error).message}</p>}
          {sessions.data && shown.length === 0 && (
            <Card className="shadow-card"><CardContent className="py-12 text-center">
              <Calendar className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
              <p className="font-medium">{view === 'upcoming' ? 'No upcoming classes are assigned to you' : 'No classes in the past 7 days'}</p>
              <p className="mt-2 text-sm text-muted-foreground">An admin links your coach account to your name on the schedule under Schedule → Instructors.</p>
            </CardContent></Card>
          )}

          {Object.entries(days).map(([day, daySessions]) => (
            <section key={day} className="space-y-3">
              <h2 className="font-hero text-lg uppercase">{formatClassDayLong(daySessions[0].start_time)}</h2>
              {daySessions.map(session => {
                const booked = session.booked_count ?? 0;
                const started = new Date(session.start_time).getTime() <= now;
                const cancelled = session.status === 'cancelled';
                const over = new Date(session.end_time).getTime() < now;
                const live = displays.data?.get(session.id);
                const plan = plans.data?.get(session.id) ?? null;
                return (
                  <Card key={session.id} className="shadow-card">
                    <CardContent className="py-4">
                      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                        <div>
                          <p className="text-lg font-semibold">{session.classes.class_types.name}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                            <span>{formatClassTime(session.start_time)} – {formatClassTime(session.end_time)} ET</span>
                            <span className="flex items-center gap-1"><Users className="h-4 w-4" />{booked}/{session.capacity} booked</span>
                            <span className="flex items-center gap-1">{session.classes.is_online ? <Monitor className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}{session.classes.is_online ? 'Zoom' : 'Studio'}</span>
                            {session.instructor_name && <span>{session.instructor_name}</span>}
                          </div>
                          {cancelled && <p className="mt-2 text-sm text-destructive">Cancelled: {session.cancellation_reason}</p>}
                          {live && !cancelled && <p className="mt-2 text-sm font-medium text-drake-teal-light">On the studio screen: {live.title}</p>}
                          {!cancelled && !over && (
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm">
                              <ClipboardList className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                              {plan
                                ? <span><span className="text-muted-foreground">Planned:</span> <span className="font-medium">{plan.title}</span>{plan.minutes ? <span className="text-muted-foreground"> · about {plan.minutes} min</span> : null}</span>
                                : <span className="text-muted-foreground">No workout planned</span>}
                              <Button variant="link" className="h-11 px-1 text-drake-teal-light sm:h-9" onClick={() => setPlanFor(session)}>{plan ? 'Change plan' : 'Plan one'}</Button>
                            </p>
                          )}
                          {plan?.note && !cancelled && <p className="mt-1 max-w-prose rounded-lg bg-muted px-3 py-2 text-sm"><span className="font-medium">Handoff note:</span> {plan.note}</p>}
                        </div>
                        {cancelled ? <Badge variant="destructive">Cancelled</Badge> : (
                          <div className="flex flex-wrap gap-2 md:shrink-0 md:justify-end lg:flex-nowrap">
                            <Button size="sm" variant={openId === session.id ? 'default' : 'outline'} aria-expanded={openId === session.id} onClick={() => setOpenId(openId === session.id ? null : session.id)}>{openId === session.id ? 'Hide roster' : 'Roster & check-in'}</Button>
                            {live
                              ? <Button size="sm" variant="outline" asChild><Link to={`/coach/remote/${live.id}`}><MonitorPlay className="mr-1.5 h-4 w-4" />Workout remote</Link></Button>
                              : !over && <Button size="sm" variant="outline" onClick={() => setPresentFor(session.id)}><MonitorPlay className="mr-1.5 h-4 w-4" />Present workout</Button>}
                            {!started && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setCancelTarget(session)}>Cancel class</Button>}
                          </div>
                        )}
                      </div>
                      {openId === session.id && !cancelled && <SessionRoster session={session} started={started} isAdmin={isAdmin} />}
                    </CardContent>
                  </Card>
                );
              })}
            </section>
          ))}
          </TabsContent>
        </Tabs>

        <ConfirmDialog
          open={Boolean(cancelTarget)}
          onOpenChange={open => { if (!open) { setCancelTarget(null); setReason(''); } }}
          title="Cancel this class?"
          description={cancelTarget ? `${cancelTarget.classes.class_types.name}, ${formatClassDayLong(cancelTarget.start_time)} at ${formatClassTime(cancelTarget.start_time)}. Everyone booked or waitlisted is emailed and every credit is returned. This cannot be undone.` : ''}
          confirmLabel="Cancel class and notify members"
          destructive
          busy={cancelClass.isPending}
          confirmDisabled={reason.trim().length < 3}
          onConfirm={() => cancelClass.mutate()}
        >
          <Textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={300} placeholder="Reason members will see, e.g. Coach is unwell" aria-label="Reason members will see" />
        </ConfirmDialog>
        <PresentDialog
          open={Boolean(presentFor)} onOpenChange={open => { if (!open) setPresentFor(null); }} scheduleId={presentFor}
          planned={presentFor ? plans.data?.get(presentFor) ?? null : null}
        />
        <PlanWorkoutDialog
          open={Boolean(planFor)} onOpenChange={open => { if (!open) setPlanFor(null); }} scheduleId={planFor?.id ?? null}
          classLabel={planFor ? `${planFor.classes.class_types.name}, ${formatClassDay(planFor.start_time)} at ${formatClassTime(planFor.start_time)}` : ''}
          plan={planFor ? plans.data?.get(planFor.id) ?? null : null}
        />
      </CoachLayout>
    </>
  );
}
