import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Award, CheckCircle2, HeartPulse, Loader2, Sparkles, Undo2, UserX } from 'lucide-react';
import { toast } from 'sonner';
import { IntakeButton, useIntakeIndex } from '@/components/intake/IntakeRecords';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import { supabase } from '@/integrations/supabase/client';
import { isMilestone } from '@/lib/milestones';
import { isTimeoutError, withTimeout } from '@/lib/withTimeout';
import { rosterOccupancy } from '@/lib/rosterOccupancy';

interface RosterEntry { booking_id: string; user_id: string; name: string; status: string; checked_in: boolean; first_class: boolean; attended_before: number; health_note: string | null }
interface Roster { booked_count?: number | null; bookings: RosterEntry[]; waitlist: { waitlist_id: string; position: number; name: string }[] }
type AttendanceState = 'checked_in' | 'no_show' | 'reset';

const firstName = (name: string) => name.split(' ')[0];
const list = (names: string[]) => names.join(', ');

/** A class roster for the coach running it: who to know about before class, then one-tap attendance. */
export function SessionRoster({ scheduleId, started, isAdmin }: { scheduleId: string; started: boolean; isAdmin: boolean }) {
  const queryClient = useQueryClient();
  const online = useOnlineStatus();
  const intakes = useIntakeIndex();
  const roster = useQuery({
    queryKey: ['staff-roster', scheduleId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('staff_class_roster', { _schedule_id: scheduleId });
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
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['staff-roster', scheduleId] });
      void queryClient.invalidateQueries({ queryKey: ['roster-flags'] });
    },
  });

  if (roster.isLoading) return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-primary" aria-label="Loading roster" /></div>;
  if (roster.isError) return <p role="alert" className="py-4 text-sm text-destructive">{(roster.error as Error).message}</p>;
  const entries = roster.data?.bookings ?? [];
  const occupancy = rosterOccupancy(roster.data?.booked_count, entries);
  const pending = entries.filter(entry => entry.status === 'confirmed');
  const busy = (bookingId: string) => mark.isPending && Boolean(mark.variables?.some(item => item.bookingId === bookingId));
  const offlineTitle = !online ? "You're offline" : undefined;
  const newcomers = entries.filter(entry => entry.first_class);
  const withNotes = entries.filter(entry => entry.health_note);
  const milestones = entries.filter(entry => isMilestone(entry.attended_before + 1));
  const headsUp = newcomers.length + withNotes.length + milestones.length > 0;

  return (
    <div className="mt-4 space-y-3 border-t pt-4">
      {occupancy.additionalHeld > 0 && <p role="status" className="text-sm text-muted-foreground">{occupancy.appBookings} app bookings · {occupancy.effective} spots occupied in total. Additional occupied spots include the PunchPass sync; names are available in PunchPass.</p>}
      {entries.length === 0 ? <p className="text-sm text-muted-foreground">No app bookings for this class yet.</p> : (
        <>
          {headsUp && (
            <section aria-label="Before class" className="space-y-1.5 rounded-lg bg-muted p-3 text-sm">
              <h3 className="app-kicker">Before class</h3>
              {newcomers.length > 0 && <p className="flex gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden /><span><span className="font-medium">First class:</span> {list(newcomers.map(entry => entry.name))}</span></p>}
              {withNotes.length > 0 && <p className="flex gap-2"><HeartPulse className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden /><span><span className="font-medium">Health notes:</span> {list(withNotes.map(entry => entry.name))}</span></p>}
              {milestones.length > 0 && <p className="flex gap-2"><Award className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /><span><span className="font-medium">Milestone today:</span> {list(milestones.map(entry => `${firstName(entry.name)} (class ${entry.attended_before + 1})`))}</span></p>}
            </section>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">{entries.filter(entry => entry.checked_in).length} of {entries.length} checked in</p>
            {pending.length > 1 && <Button loading={mark.isPending && (mark.variables?.length ?? 0) > 1} loadingText="Updating…" size="sm" variant="outline" disabled={!online || mark.isPending} onClick={() => mark.mutate(pending.map(entry => ({ bookingId: entry.booking_id, state: 'checked_in' as const })))}>Check in all {pending.length}</Button>}
          </div>
          <ul className="divide-y">
            {entries.map(entry => {
              const classNumber = entry.attended_before + 1;
              const hasIntake = (intakes.data ?? []).some(record => record.user_id === entry.user_id);
              return (
                <li key={entry.booking_id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{entry.name}</span>
                      {entry.first_class && <Badge variant="warning" className="gap-1"><Sparkles className="h-3 w-3" aria-hidden />First class</Badge>}
                      {isMilestone(classNumber) && <Badge variant="success" className="gap-1"><Award className="h-3 w-3" aria-hidden />Class {classNumber} today</Badge>}
                      {entry.status === 'no_show' && <Badge variant="destructive">No-show</Badge>}
                    </div>
                    {entry.health_note && (
                      <p className="flex max-w-prose gap-2 rounded-md bg-danger/10 px-2.5 py-2 text-sm">
                        <HeartPulse className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
                        <span className="min-w-0 break-words"><span className="sr-only">Health note: </span>{entry.health_note}</span>
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 sm:shrink-0 sm:justify-end">
                    {entry.checked_in || entry.status === 'no_show' ? (
                      <Button loading={busy(entry.booking_id)} loadingText="Updating…" size="sm" variant="ghost" disabled={!online || mark.isPending} title={offlineTitle} onClick={() => mark.mutate([{ bookingId: entry.booking_id, state: 'reset' }])}><Undo2 className="h-4 w-4" />{entry.checked_in ? 'Checked in · Undo' : 'Undo'}</Button>
                    ) : (
                      <>
                        <Button loading={busy(entry.booking_id)} loadingText="Updating…" size="sm" disabled={!online || mark.isPending} title={offlineTitle} onClick={() => mark.mutate([{ bookingId: entry.booking_id, state: 'checked_in' }])}><CheckCircle2 className="h-4 w-4" />{!online ? 'Offline' : 'Check in'}</Button>
                        {started && <Button loading={busy(entry.booking_id)} loadingText="Updating…" size="sm" variant="outline" disabled={!online || mark.isPending} title={offlineTitle} onClick={() => mark.mutate([{ bookingId: entry.booking_id, state: 'no_show' }])}><UserX className="h-4 w-4" />No-show</Button>}
                      </>
                    )}
                    {hasIntake && <IntakeButton size="sm" memberId={entry.user_id} name={entry.name} records={intakes.data ?? []} />}
                    {isAdmin && <Button size="sm" variant="ghost" asChild><Link to={`/admin/members/${entry.user_id}`}>Member</Link></Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {(roster.data?.waitlist.length ?? 0) > 0 && (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p className="font-medium">Waitlist</p>
          <ol className="mt-1 list-inside list-decimal text-muted-foreground">{(roster.data?.waitlist ?? []).map(entry => <li key={entry.waitlist_id}>{entry.name}</li>)}</ol>
        </div>
      )}
    </div>
  );
}
