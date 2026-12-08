import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Loader2, Pencil, Plus, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';
import { studioDateKey, studioTimeKey } from '@/lib/studioTime';
import { WEEKDAYS, coachEligible, ensureClassId, useClassTypes, useStaffAccounts } from './shared';

interface Template {
  id: string; class_id: string; weekday: number; start_time: string; duration_minutes: number; capacity: number; coach_id: string | null;
  instructor_name: string | null; month_week: number | null; starts_on: string; ends_on: string | null; is_active: boolean;
  classes: { class_type_id: string; is_online: boolean | null; class_types: { name: string } };
}
interface Draft { id?: string; classTypeId: string; online: boolean; weekday: number; time: string; duration: number; capacity: number; instructor: string; coachId: string; monthWeek: string; startsOn: string; endsOn: string; active: boolean }

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th'];
const clock = (time: string) => { const [hour, minute] = time.split(':').map(Number); return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`; };
const blank = (): Draft => ({ classTypeId: '', online: false, weekday: 1, time: '08:00', duration: 60, capacity: 12, instructor: '', coachId: 'none', monthWeek: 'weekly', startsOn: studioDateKey(new Date()), endsOn: '', active: true });

export default function TemplatesPanel() {
  const queryClient = useQueryClient();
  const staff = useStaffAccounts();
  const classTypes = useClassTypes();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Template | null>(null);
  const set = (patch: Partial<Draft>) => setDraft(current => current && ({ ...current, ...patch }));
  const refresh = () => { void queryClient.invalidateQueries({ queryKey: ['class-templates'] }); void queryClient.invalidateQueries({ queryKey: ['admin-sessions'] }); };

  const templates = useQuery({
    queryKey: ['class-templates'],
    queryFn: async () => {
      const { data, error } = await supabase.from('class_templates').select('*,classes!inner(class_type_id,is_online,class_types!inner(name))').order('weekday').order('start_time');
      if (error) throw error;
      return (data ?? []) as unknown as Template[];
    },
  });

  const save = useMutation({
    mutationFn: async (value: Draft) => {
      if (!value.classTypeId) throw new Error('Choose a class type.');
      if (value.endsOn && value.endsOn < value.startsOn) throw new Error('The end date must be after the start date.');
      const row = {
        class_id: await ensureClassId(value.classTypeId, value.online), weekday: value.weekday, start_time: value.time, duration_minutes: value.duration, capacity: value.capacity,
        instructor_name: value.instructor.trim() || null, coach_id: value.coachId === 'none' ? null : value.coachId,
        month_week: value.monthWeek === 'weekly' ? null : Number(value.monthWeek), starts_on: value.startsOn, ends_on: value.endsOn || null, is_active: value.active,
      };
      const result = value.id ? await supabase.from('class_templates').update(row).eq('id', value.id) : await supabase.from('class_templates').insert(row);
      if (result.error) throw result.error;
    },
    onSuccess: () => { toast.success('Recurring class saved. Generate sessions to add it to the schedule.'); setDraft(null); refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const toggle = useMutation({
    mutationFn: async (template: Template) => { const { error } = await supabase.from('class_templates').update({ is_active: !template.is_active }).eq('id', template.id); if (error) throw error; },
    onSuccess: refresh, onError: (error: Error) => toast.error(error.message),
  });

  const remove = useMutation({
    mutationFn: async () => { const { error } = await supabase.from('class_templates').delete().eq('id', removing!.id); if (error) throw error; },
    onSuccess: () => { toast.success('Recurring class removed. Sessions already on the schedule stay.'); setRemoving(null); refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const generate = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc('generate_class_sessions', {}); if (error) throw error; return data as number; },
    onSuccess: count => { toast.success(count ? `${count} new session(s) added to the schedule` : 'The schedule is already up to date'); refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  // One-click start for the PunchPass cutover: turn the imported weekly pattern into recurring templates.
  const derive = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from('class_schedules').select('class_id,start_time,end_time,capacity,instructor_name').not('punchpass_source_key', 'is', null).eq('status', 'scheduled').gte('start_time', new Date().toISOString()).limit(500);
      if (error) throw error;
      const slots = new Map<string, { class_id: string; weekday: number; time: string; duration: number; capacity: number; count: number; instructors: Record<string, number> }>();
      for (const row of data ?? []) {
        const weekday = new Date(`${studioDateKey(row.start_time)}T12:00:00Z`).getUTCDay();
        const time = studioTimeKey(row.start_time);
        const key = `${row.class_id}|${weekday}|${time}`;
        const slot = slots.get(key) ?? { class_id: row.class_id, weekday, time, duration: Math.round((new Date(row.end_time).getTime() - new Date(row.start_time).getTime()) / 60_000), capacity: row.capacity, count: 0, instructors: {} };
        slot.count += 1;
        if (row.instructor_name) slot.instructors[row.instructor_name] = (slot.instructors[row.instructor_name] ?? 0) + 1;
        slots.set(key, slot);
      }
      const existing = new Set((templates.data ?? []).map(template => `${template.class_id}|${template.weekday}|${template.start_time.slice(0, 5)}`));
      const rows = [...slots.entries()].filter(([key, slot]) => slot.count >= 2 && !existing.has(key)).map(([, slot]) => ({
        class_id: slot.class_id, weekday: slot.weekday, start_time: slot.time, duration_minutes: slot.duration, capacity: Math.max(1, slot.capacity),
        instructor_name: Object.entries(slot.instructors).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      }));
      if (rows.length) { const inserted = await supabase.from('class_templates').insert(rows); if (inserted.error) throw inserted.error; }
      return rows.length;
    },
    onSuccess: count => { toast.success(count ? `${count} recurring class(es) created from the current schedule. Review instructors, then generate sessions.` : 'Every weekly slot already has a recurring class'); refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  const edit = (template: Template) => setDraft({
    id: template.id, classTypeId: template.classes.class_type_id, online: Boolean(template.classes.is_online), weekday: template.weekday, time: template.start_time.slice(0, 5),
    duration: template.duration_minutes, capacity: template.capacity, instructor: template.instructor_name ?? '', coachId: template.coach_id ?? 'none',
    monthWeek: template.month_week ? String(template.month_week) : 'weekly', startsOn: template.starts_on, endsOn: template.ends_on ?? '', active: template.is_active,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <p className="max-w-2xl text-sm text-muted-foreground">Recurring classes add sessions to the schedule automatically, several weeks ahead. Editing one session never changes the recurring class, and existing sessions are never duplicated.</p>
        <div className="flex flex-wrap gap-2">
          <Button loading={derive.isPending} loadingText="Reading…" variant="outline" disabled={derive.isPending} onClick={() => derive.mutate()}><Wand2 className="h-4 w-4" />{'Build from current schedule'}</Button>
          <Button loading={generate.isPending} loadingText="Generating…" variant="outline" disabled={generate.isPending} onClick={() => generate.mutate()}><CalendarPlus className="h-4 w-4" />{'Generate sessions'}</Button>
          <Button onClick={() => setDraft(blank())}><Plus className="h-4 w-4" />New recurring class</Button>
        </div>
      </div>

      {templates.isLoading && <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading recurring classes" /></div>}
      {templates.isError && <p role="alert" className="text-destructive">{(templates.error as Error).message}</p>}
      {templates.data?.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground">No recurring classes yet. Use “Build from current schedule” to copy the weekly pattern already imported from PunchPass.</CardContent></Card>}

      <div className="grid gap-3 md:grid-cols-2">
        {(templates.data ?? []).map(template => (
          <Card key={template.id} className={template.is_active ? undefined : 'opacity-60'}>
            <CardContent className="space-y-3 py-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{template.month_week ? `${ORDINALS[template.month_week - 1]} ${WEEKDAYS[template.weekday]} of the month` : `Every ${WEEKDAYS[template.weekday]}`} · {clock(template.start_time)}</p>
                  <p className="text-sm text-muted-foreground">{template.classes.class_types.name} · {template.classes.is_online ? 'Zoom' : 'Studio'} · {template.duration_minutes} min · cap {template.capacity}</p>
                  <p className="text-sm text-muted-foreground">{template.instructor_name ?? 'No instructor set'}{template.ends_on ? ` · ends ${template.ends_on}` : ''}</p>
                </div>
                <Badge variant={template.is_active ? 'default' : 'secondary'}>{template.is_active ? 'Active' : 'Paused'}</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="mr-auto flex items-center gap-2 text-sm"><Switch checked={template.is_active} disabled={toggle.isPending} onCheckedChange={() => toggle.mutate(template)} />Generate sessions</label>
                <Button size="sm" variant="outline" onClick={() => edit(template)}><Pencil className="h-4 w-4" />Edit</Button>
                <Button size="sm" variant="ghost" className="text-destructive" aria-label="Remove recurring class" onClick={() => setRemoving(template)}><Trash2 className="h-4 w-4" /></Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={Boolean(draft)} onOpenChange={open => { if (!open) setDraft(null); }}>
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader><DialogTitle>{draft?.id ? 'Edit recurring class' : 'New recurring class'}</DialogTitle><DialogDescription>Times are Eastern. Changes apply to sessions generated from now on.</DialogDescription></DialogHeader>
          {draft && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2"><Label>Class type</Label>
                <Select value={draft.classTypeId} onValueChange={value => { const type = classTypes.data?.find(item => item.id === value); set({ classTypeId: value, duration: type?.default_duration ?? draft.duration }); }}>
                  <SelectTrigger><SelectValue placeholder="Choose a class type" /></SelectTrigger>
                  <SelectContent>{(classTypes.data ?? []).map(type => <SelectItem key={type.id} value={type.id}>{type.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Format</Label>
                <Select value={draft.online ? 'zoom' : 'studio'} onValueChange={value => set({ online: value === 'zoom', capacity: value === 'zoom' ? 10 : 12 })}>
                  <SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="studio">In studio</SelectItem><SelectItem value="zoom">Zoom</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Repeats</Label>
                <Select value={draft.monthWeek} onValueChange={value => set({ monthWeek: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="weekly">Every week</SelectItem>{ORDINALS.map((label, index) => <SelectItem key={label} value={String(index + 1)}>{label} of the month</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label>Day</Label>
                <Select value={String(draft.weekday)} onValueChange={value => set({ weekday: Number(value) })}>
                  <SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{WEEKDAYS.map((day, index) => <SelectItem key={day} value={String(index)}>{day}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="template-time">Start time (ET)</Label><Input id="template-time" type="time" value={draft.time} onChange={event => set({ time: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="template-length">Length (minutes)</Label><Input id="template-length" type="number" min={15} max={240} value={draft.duration} onChange={event => set({ duration: Number(event.target.value) })} /></div>
              <div className="space-y-1.5"><Label htmlFor="template-capacity">Capacity</Label><Input id="template-capacity" type="number" min={1} max={100} value={draft.capacity} onChange={event => set({ capacity: Number(event.target.value) })} /></div>
              <div className="space-y-1.5"><Label htmlFor="template-instructor">Instructor shown to members</Label><Input id="template-instructor" value={draft.instructor} onChange={event => set({ instructor: event.target.value })} placeholder="e.g. David" /></div>
              <div className="space-y-1.5"><Label>Coach account</Label>
                <Select value={draft.coachId} onValueChange={value => set({ coachId: value })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="none">Use instructor link</SelectItem>{(staff.data ?? []).filter(coachEligible).map(account => <SelectItem key={account.id} value={account.id}>{account.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5"><Label htmlFor="template-start">Starts on</Label><Input id="template-start" type="date" value={draft.startsOn} onChange={event => set({ startsOn: event.target.value })} /></div>
              <div className="space-y-1.5"><Label htmlFor="template-end">Ends on (optional)</Label><Input id="template-end" type="date" value={draft.endsOn} onChange={event => set({ endsOn: event.target.value })} /></div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={() => setDraft(null)}>Close</Button><Button loading={save.isPending} loadingText="Saving…" disabled={save.isPending} onClick={() => draft && save.mutate(draft)}>{'Save recurring class'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={Boolean(removing)} onOpenChange={open => { if (!open) setRemoving(null); }} title="Remove this recurring class?"
        description="No new sessions will be generated. Sessions already on the schedule, and their bookings, are kept — cancel those individually if needed."
        confirmLabel="Remove recurring class" destructive busy={remove.isPending} onConfirm={() => remove.mutate()} />
    </div>
  );
}
