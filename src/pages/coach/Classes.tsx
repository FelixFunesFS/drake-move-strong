import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { HybridClassCard, type CoachSession as Session } from '@/components/coach/HybridClassCard';
import { groupHybridClasses } from '@/lib/hybridClasses';
import { SEO } from '@/components/SEO';
import { Card, CardContent } from '@/components/ui/card';
import { ClassWeekStrip } from '@/components/schedule/ClassWeekStrip';
import { useClassDate } from '@/hooks/useClassDate';
import { Textarea } from '@/components/ui/textarea';
import { PlanWorkoutDialog } from '@/components/workouts/PlanWorkoutDialog';
import { PresentDialog } from '@/components/workouts/PresentDialog';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useRosterFlags } from '@/hooks/useRosterFlags';
import { useActiveDisplays, useClassPlans } from '@/hooks/useWorkouts';
import { supabase } from '@/integrations/supabase/client';
import { flushQueuedMessages } from '@/lib/messagingClient';
import { runsSession } from '@/lib/sessionStaff';
import { addDaysToKey, formatClassDay, formatClassDayLong, formatClassTime, studioDateKey } from '@/lib/studioTime';

export default function CoachClasses() {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const today = studioDateKey(new Date());
  const minDate = addDaysToKey(today, -7);
  const maxDate = addDaysToKey(today, 21);
  const classDate = useClassDate(minDate, maxDate);
  const [openId, setOpenId] = useState<string | null>(() => params.get('active'));
  const [cancelTarget, setCancelTarget] = useState<Session | null>(null);
  const [reason, setReason] = useState('');
  const [presentFor, setPresentFor] = useState<string | null>(() => params.get('present'));
  const [planFor, setPlanFor] = useState<Session | null>(null);
  const plans = useClassPlans();

  const displays = useActiveDisplays();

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
      return ((data ?? []) as unknown as Session[]).filter(session => runsSession(session, user?.id, isAdmin));
    },
  });

  const cancelClass = useMutation({
    mutationFn: async () => {
      if (!cancelTarget) throw new Error('Choose a class to cancel.');
      const { data, error } = await supabase.rpc('cancel_class_session', { _schedule_id: cancelTarget.id, _reason: reason });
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

  const grouped = groupHybridClasses(sessions.data ?? []);
  const shown = (sessions.data ?? []).filter(session => studioDateKey(session.start_time) === classDate.date);
  const counts = grouped.reduce<Record<string, number>>((totals, slot) => { const key = studioDateKey(slot.primary.start_time); totals[key] = (totals[key] ?? 0) + 1; return totals; }, {});
  const flags = useRosterFlags(shown.filter(session => session.status !== 'cancelled').map(session => session.id));

  return (
    <>
      <SEO title="My Classes" description="Class rosters and check-in for Drake Fitness coaches." />
      <>
        <div className="space-y-6">
          <h1 className="font-hero text-3xl uppercase md:text-4xl">{isAdmin ? 'All Classes' : 'My Classes'}</h1>
          <ClassWeekStrip {...classDate} minDate={minDate} maxDate={maxDate} counts={counts} loading={sessions.isLoading} />
          {sessions.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading classes" /></div>}
          {sessions.isError && <p role="alert" className="text-destructive">{(sessions.error as Error).message}</p>}
          {sessions.data && shown.length === 0 && (
            <Card className="shadow-card"><CardContent className="py-12 text-center">
              <Calendar className="mx-auto mb-4 h-12 w-12 text-muted-foreground" />
              <p className="font-medium">{isAdmin ? 'No classes on this day' : 'No assigned classes on this day'}</p>

            </CardContent></Card>
          )}

          {shown.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-hero text-lg uppercase">{formatClassDayLong(shown[0].start_time)}</h2>
              {grouped.filter(slot => studioDateKey(slot.primary.start_time) === classDate.date).map(slot => (
                <HybridClassCard key={slot.id} slot={slot} isAdmin={isAdmin}
                  open={slot.sessions.some(session => session.id === openId)}
                  onToggle={() => setOpenId(slot.sessions.some(session => session.id === openId) ? null : slot.id)}
                  plans={plans.data} displays={displays.data} flags={flags.data}
                  onPlan={setPlanFor} onPresent={setPresentFor} onCancel={setCancelTarget} />
              ))}
            </section>
          )}
        </div>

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
      </>
    </>
  );
}
