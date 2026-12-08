import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, MapPin, Monitor, Pencil, Plus, Users, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ClassWeekStrip } from '@/components/schedule/ClassWeekStrip';
import { useClassDate } from '@/hooks/useClassDate';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { flushQueuedMessages } from '@/lib/messagingClient';
import { addDaysToKey, formatClassDayLong, formatClassTime, studioDateKey, studioTimeKey, studioToUtc } from '@/lib/studioTime';
import { coachEligible, ensureClassId, useClassTypes, useStaffAccounts } from './shared';

interface Session {
  id: string; start_time: string; end_time: string; capacity: number; booked_count: number | null; status: string | null;
  instructor_name: string | null; original_instructor_name: string | null; coach_id: string | null; notes: string | null;
  cancellation_reason: string | null; punchpass_source_key: string | null; template_id: string | null;
  classes: { is_online: boolean | null; class_types: { name: string } };
}
interface Draft { classTypeId: string; online: boolean; date: string; time: string; duration: number; capacity: number; instructor: string; coachId: string; notes: string }

const minutesBetween = (start: string, end: string) => Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60_000);
const blankDraft = (): Draft => ({ classTypeId: '', online: false, date: studioDateKey(new Date()), time: '09:00', duration: 60, capacity: 12, instructor: '', coachId: 'none', notes: '' });

export default function SessionsPanel() {
  const queryClient = useQueryClient();
  const classDate = useClassDate();
  const staff = useStaffAccounts();
  const classTypes = useClassTypes();
  const [showCancelled, setShowCancelled] = useState(false);
  const [editing, setEditing] = useState<Session | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(blankDraft);
  const [cancelling, setCancelling] = useState<Session | null>(null);
  const [reason, setReason] = useState('');
  const set = (patch: Partial<Draft>) => setDraft(current => ({ ...current, ...patch }));
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-sessions'] });

  const sessions = useQuery({
    queryKey: ['admin-sessions', classDate.weekStart],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('class_schedules')
        .select('id,start_time,end_time,capacity,booked_count,status,instructor_name,original_instructor_name,coach_id,notes,cancellation_reason,punchpass_source_key,template_id,classes!inner(is_online,class_types!inner(name))')
        .gte('start_time', studioToUtc(classDate.weekStart, '00:00').toISOString())
        .lt('start_time', studioToUtc(addDaysToKey(classDate.weekStart, 7), '00:00').toISOString())
        .order('start_time')
        .limit(250);
      if (error) throw error;
      return (data ?? []) as unknown as Session[];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const start = studioToUtc(draft.date, draft.time);
      const end = new Date(start.getTime() + draft.duration * 60_000);
      if (!Number.isFinite(start.getTime()) || draft.duration < 15) throw new Error('Enter a valid date, time and length.');
      if (creating) {
        if (!draft.classTypeId) throw new Error('Choose a class type.');
        const classId = await ensureClassId(draft.classTypeId, draft.online);
        const { error } = await supabase.from('class_schedules').insert({
          class_id: classId, start_time: start.toISOString(), end_time: end.toISOString(), capacity: draft.capacity, booked_count: 0, status: 'scheduled',
          instructor_name: draft.instructor.trim() || null, coach_id: draft.coachId === 'none' ? null : draft.coachId, notes: draft.notes.trim() || null,
        });
        if (error) throw error;
        return 'Class added to the schedule';
      }
      const current = editing;
      if (!current) throw new Error('Choose a class to edit.');
      const { data, error } = await supabase.rpc('update_class_session', {
        _schedule_id: current.id,
        _capacity: draft.capacity !== current.capacity ? draft.capacity : undefined,
        _instructor_name: draft.instructor.trim() !== (current.instructor_name ?? '') ? draft.instructor.trim() : undefined,
        _coach_id: draft.coachId !== 'none' && draft.coachId !== current.coach_id ? draft.coachId : undefined,
        _clear_coach: draft.coachId === 'none' && Boolean(current.coach_id),
        _start_time: start.getTime() !== new Date(current.start_time).getTime() ? start.toISOString() : undefined,
        _end_time: end.getTime() !== new Date(current.end_time).getTime() ? end.toISOString() : undefined,
        _notes: draft.notes !== (current.notes ?? '') ? draft.notes : undefined,
      });
      if (error) throw error;
      const result = data as { members_notified: number; waitlist_promoted: number };
      return `Class updated${result.members_notified ? ` · ${result.members_notified} member(s) told about the new time` : ''}${result.waitlist_promoted ? ` · ${result.waitlist_promoted} moved off the waitlist` : ''}`;
    },
    onSuccess: message => { toast.success(message); setEditing(null); setCreating(false); flushQueuedMessages(); void refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const cancel = useMutation({
    mutationFn: async () => {
      if (!cancelling) throw new Error('Choose a class to cancel.');
      const { data, error } = await supabase.rpc('cancel_class_session', { _schedule_id: cancelling.id, _reason: reason });
      if (error) throw error;
      return data as { cancelled_bookings: number; refunded_credits: number; waitlist_notified: number };
    },
    onSuccess: result => { toast.success(`Class cancelled · ${result.cancelled_bookings + result.waitlist_notified} member(s) notified · ${result.refunded_credits} credit(s) returned`); setCancelling(null); setReason(''); flushQueuedMessages(); void refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const openEdit = (session: Session) => {
    setDraft({ classTypeId: '', online: Boolean(session.classes.is_online), date: studioDateKey(session.start_time), time: studioTimeKey(session.start_time), duration: minutesBetween(session.start_time, session.end_time), capacity: session.capacity, instructor: session.instructor_name ?? '', coachId: session.coach_id ?? 'none', notes: session.notes ?? '' });
    setEditing(session);
  };
  const shown = (sessions.data ?? []).filter(session => showCancelled || !['cancelled', 'source_removed'].includes(session.status ?? ''));
  const counts = shown.reduce<Record<string, number>>((totals, session) => { const key = studioDateKey(session.start_time); totals[key] = (totals[key] ?? 0) + 1; return totals; }, {});
  const selected = shown.filter(session => studioDateKey(session.start_time) === classDate.date);
  const days = selected.reduce<Record<string, Session[]>>((groups, session) => { (groups[studioDateKey(session.start_time)] ??= []).push(session); return groups; }, {});
  const formOpen = creating || Boolean(editing);
  const timeChanged = editing && studioToUtc(draft.date, draft.time).getTime() !== new Date(editing.start_time).getTime();

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex items-center gap-2 text-sm"><Switch checked={showCancelled} onCheckedChange={setShowCancelled} />Show cancelled classes</label>
        <Button onClick={() => { setDraft({ ...blankDraft(), date: classDate.date }); setCreating(true); }}><Plus className="h-4 w-4" />Add a one-off class</Button>
      </div>

      <ClassWeekStrip {...classDate} counts={counts} loading={sessions.isLoading} />

      {sessions.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading classes" /></div>}
      {sessions.isError && <p role="alert" className="text-destructive">{(sessions.error as Error).message}</p>}
      {sessions.data && selected.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground">No classes on this day.</CardContent></Card>}

      {Object.entries(days).map(([day, list]) => (
        <section key={day} className="space-y-2">
          <h3 className="font-hero text-lg uppercase">{formatClassDayLong(list[0].start_time)}</h3>
          {list.map(session => {
            const booked = session.booked_count ?? 0;
            const inactive = ['cancelled', 'source_removed'].includes(session.status ?? '');
            return (
              <Card key={session.id} className={inactive ? 'opacity-70' : undefined}>
                <CardContent className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{formatClassTime(session.start_time)} · {session.classes.class_types.name}</p>
                      <Badge variant="outline">{session.punchpass_source_key ? 'PunchPass' : session.template_id ? 'Recurring' : 'One-off'}</Badge>
                      {session.status === 'cancelled' && <Badge variant="destructive">Cancelled</Badge>}
                      {session.status === 'source_removed' && <Badge variant="destructive">Removed in PunchPass</Badge>}
                      {session.status === 'pending_capacity' && <Badge variant="secondary">Capacity pending</Badge>}
                      {session.original_instructor_name && session.original_instructor_name !== session.instructor_name && <Badge variant="secondary">Sub for {session.original_instructor_name}</Badge>}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1"><Users className="h-4 w-4" />{booked}/{session.capacity}</span>
                      <span className="flex items-center gap-1">{session.classes.is_online ? <Monitor className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}{session.classes.is_online ? 'Zoom' : 'Studio'}</span>
                      <span>{session.instructor_name ?? 'No instructor set'}{session.coach_id ? '' : ' · no coach account linked'}</span>
                      <span>{minutesBetween(session.start_time, session.end_time)} min</span>
                    </div>
                    {session.cancellation_reason && <p className="mt-1 text-sm text-destructive">Reason: {session.cancellation_reason}</p>}
                    {session.notes && <p className="mt-1 text-sm text-muted-foreground">Note: {session.notes}</p>}
                  </div>
                  {!inactive && (
                    <div className="flex shrink-0 gap-2">
                      <Button size="sm" variant="outline" onClick={() => openEdit(session)}><Pencil className="h-4 w-4" />Edit</Button>
                      <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setCancelling(session)}><XCircle className="h-4 w-4" />Cancel</Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </section>
      ))}

      <Dialog open={formOpen} onOpenChange={open => { if (!open) { setEditing(null); setCreating(false); } }}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{creating ? 'Add a one-off class' : `Edit ${editing?.classes.class_types.name}`}</DialogTitle>
            <DialogDescription>{creating ? 'For a single session. Use Recurring for weekly classes.' : 'Changes apply to this session only. Times are Eastern.'}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {creating && (
              <>
                <div className="space-y-1.5 sm:col-span-2"><Label>Class type</Label>
                  <Select value={draft.classTypeId} onValueChange={value => { const type = classTypes.data?.find(item => item.id === value); set({ classTypeId: value, duration: type?.default_duration ?? draft.duration, capacity: type?.default_capacity || draft.capacity }); }}>
                    <SelectTrigger><SelectValue placeholder="Choose a class type" /></SelectTrigger>
                    <SelectContent>{(classTypes.data ?? []).map(type => <SelectItem key={type.id} value={type.id}>{type.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 sm:col-span-2"><Label>Format</Label>
                  <Select value={draft.online ? 'zoom' : 'studio'} onValueChange={value => set({ online: value === 'zoom', capacity: value === 'zoom' ? 10 : 12 })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="studio">In studio</SelectItem><SelectItem value="zoom">Zoom</SelectItem></SelectContent>
                  </Select>
                </div>
              </>
            )}
            <div className="space-y-1.5"><Label htmlFor="session-date">Date</Label><Input id="session-date" type="date" value={draft.date} onChange={event => set({ date: event.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="session-time">Start time (ET)</Label><Input id="session-time" type="time" value={draft.time} onChange={event => set({ time: event.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="session-length">Length (minutes)</Label><Input id="session-length" type="number" min={15} max={240} value={draft.duration} onChange={event => set({ duration: Number(event.target.value) })} /></div>
            <div className="space-y-1.5"><Label htmlFor="session-capacity">Capacity</Label><Input id="session-capacity" type="number" min={1} max={100} value={draft.capacity} onChange={event => set({ capacity: Number(event.target.value) })} /></div>
            <div className="space-y-1.5"><Label htmlFor="session-instructor">Instructor shown to members</Label><Input id="session-instructor" value={draft.instructor} onChange={event => set({ instructor: event.target.value })} placeholder="e.g. David" /></div>
            <div className="space-y-1.5"><Label>Coach account (roster access)</Label>
              <Select value={draft.coachId} onValueChange={value => set({ coachId: value })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="none">Not linked</SelectItem>{(staff.data ?? []).filter(coachEligible).map(account => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="session-notes">Internal note</Label><Textarea id="session-notes" value={draft.notes} onChange={event => set({ notes: event.target.value })} maxLength={300} /></div>
          </div>
          {timeChanged && (editing?.booked_count ?? 0) > 0 && <p role="status" className="rounded-md bg-muted p-3 text-sm">Saving emails the new time to the {editing?.booked_count} booked member(s) and anyone on the waitlist.</p>}
          <DialogFooter><Button variant="outline" onClick={() => { setEditing(null); setCreating(false); }}>Close</Button><Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : creating ? 'Add class' : 'Save changes'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(cancelling)} onOpenChange={open => { if (!open) { setCancelling(null); setReason(''); } }}
        title="Cancel this class?"
        description={cancelling ? `${cancelling.classes.class_types.name}, ${formatClassDayLong(cancelling.start_time)} at ${formatClassTime(cancelling.start_time)}. ${cancelling.booked_count ?? 0} booked member(s) and the waitlist are emailed and every credit is returned. This cannot be undone.` : ''}
        confirmLabel="Cancel class and notify members" destructive busy={cancel.isPending} confirmDisabled={reason.trim().length < 3} onConfirm={() => cancel.mutate()}
      >
        <Textarea value={reason} onChange={event => setReason(event.target.value)} maxLength={300} placeholder="Reason members will see, e.g. Studio closed for the holiday" aria-label="Reason members will see" />
      </ConfirmDialog>
    </div>
  );
}
