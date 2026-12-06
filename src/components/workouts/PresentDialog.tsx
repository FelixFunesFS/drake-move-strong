import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeCanvas } from 'qrcode.react';
import { CheckCircle2, Loader2, Monitor, Smartphone } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useIsMobile } from '@/hooks/use-mobile';
import { canEditTemplate, FEEL_LABELS, useFavoriteWorkouts, useSessionHistory, useWorkoutTemplates } from '@/hooks/useWorkouts';
import { supabase } from '@/integrations/supabase/client';
import { runsSession } from '@/lib/sessionStaff';
import { formatClassDay, formatClassTime, studioDateKey } from '@/lib/studioTime';
import { countSteps, validateProgram } from '@/lib/workoutProgram';

const NO_CLASS = 'none';

interface PresentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preselected workout (from the workout list or builder). */
  templateId?: string | null;
  /** Preselected class (from a class roster). */
  scheduleId?: string | null;
  /** The workout planned for that class. It may be another coach's private workout, known here by its title only. */
  planned?: { templateId: string; title: string } | null;
}

/** Puts a workout on the studio screen: pick the workout and the class, then open the screen and the phone remote. */
export function PresentDialog({ open, onOpenChange, templateId, scheduleId, planned }: PresentDialogProps) {
  const { user, isAdmin } = useAuth();
  const mobile = useIsMobile();
  const queryClient = useQueryClient();
  const templates = useWorkoutTemplates();
  const favorites = useFavoriteWorkouts();
  const history = useSessionHistory(open);
  const [template, setTemplate] = useState('');
  const [schedule, setSchedule] = useState(NO_CLASS);
  const [sessionId, setSessionId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTemplate(templateId ?? planned?.templateId ?? '');
    setSchedule(scheduleId ?? NO_CLASS);
    setSessionId(null);
  }, [open, templateId, scheduleId, planned?.templateId]);

  const classes = useQuery({
    queryKey: ['present-classes', user?.id, isAdmin],
    enabled: open && Boolean(user?.id),
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('class_schedules')
        .select('id,start_time,coach_id,classes!inner(coach_id,is_online,class_types!inner(name))')
        .eq('status', 'scheduled')
        .gte('end_time', new Date().toISOString())
        .lte('start_time', new Date(Date.now() + 36 * 3_600_000).toISOString())
        .order('start_time');
      if (error) throw error;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any -- joined row
      return (data ?? []).filter((row: any) => runsSession(row, user.id, isAdmin)).map((row: any) => ({
        id: row.id as string,
        label: `${studioDateKey(row.start_time) === studioDateKey(new Date()) ? 'Today' : formatClassDay(row.start_time)} ${formatClassTime(row.start_time)} · ${row.classes.class_types.name}${row.classes.is_online ? ' (Zoom)' : ''}`,
      }));
    },
  });

  const options = useMemo(
    () => (templates.data ?? [])
      .filter(item => item.status !== 'archived' && countSteps(item.content) > 0)
      .sort((a, b) => Number(favorites.ids.has(b.id)) - Number(favorites.ids.has(a.id))),
    [templates.data, favorites.ids],
  );
  const chosen = options.find(item => item.id === template) ?? null;
  // The planned workout of a class this coach runs can be presented even when it is not in their own list.
  const handoff = planned && template === planned.templateId && schedule === scheduleId && !chosen ? planned : null;
  const lastNote = history.data?.find(record => record.templateId === template && (record.feel || record.note)) ?? null;
  const mine = chosen ? canEditTemplate(chosen, user?.id, isAdmin) : false;
  // Authors present their latest edits, so those must be publishable; everyone else presents the published version.
  const issues = chosen && mine && (chosen.unpublishedChanges || !chosen.currentVersionId) ? validateProgram(chosen.content) : [];

  const start = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('start_display_session', { _template_id: template, _schedule_id: schedule === NO_CLASS ? undefined : schedule });
      if (error) throw error;
      return data;
    },
    onSuccess: id => {
      setSessionId(id);
      void queryClient.invalidateQueries({ queryKey: ['workout-templates'] });
      void queryClient.invalidateQueries({ queryKey: ['workout-template'] });
      void queryClient.invalidateQueries({ queryKey: ['workout-usage'] });
      void queryClient.invalidateQueries({ queryKey: ['display-active'] });
      void queryClient.invalidateQueries({ queryKey: ['display-active-links'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const remoteUrl = sessionId ? `${window.location.origin}/coach/remote/${sessionId}` : '';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-md overflow-y-auto text-foreground">
        {sessionId ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-success" aria-hidden />Ready to present</DialogTitle>
              <DialogDescription>
                {chosen?.name ?? handoff?.title} is loaded and waiting. Nothing starts until you press Start.
                A screen left on the Studio screen page picks it up by itself.
              </DialogDescription>
            </DialogHeader>
            {!mobile && (
              <div className="flex items-center gap-4 rounded-xl border bg-muted/50 p-4">
                <div className="shrink-0 rounded-lg bg-card p-2"><QRCodeCanvas value={remoteUrl} size={112} aria-label="QR code that opens the remote on your phone" /></div>
                <p className="text-sm text-muted-foreground"><strong className="text-foreground">Control from your phone.</strong> Scan to open this workout’s remote. If asked, sign in with your staff account; you return here automatically.</p>
              </div>
            )}
            <DialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
              <Button asChild className="h-12 w-full" variant={mobile ? 'default' : 'outline'}>
                <Link to={`/coach/remote/${sessionId}`}><Smartphone className="mr-2 h-4 w-4" />Open phone remote</Link>
              </Button>
              <Button asChild className="h-12 w-full" variant={mobile ? 'outline' : 'default'}>
                <Link to={`/coach/display/${sessionId}${mobile ? '?view=tv' : ''}`}><Monitor className="mr-2 h-4 w-4" />{mobile ? 'View TV layout' : 'Open studio TV screen'}</Link>
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Present on the studio screen</DialogTitle>
              <DialogDescription>The screen shows movements, doses, timers and cues only. No member names or notes ever appear on it.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="present-template">Workout</Label>
                <Select value={template} onValueChange={setTemplate}>
                  <SelectTrigger id="present-template" className="h-11"><SelectValue placeholder={templates.isLoading ? 'Loading workouts…' : 'Choose a workout'} /></SelectTrigger>
                  <SelectContent>
                    {planned && !options.some(item => item.id === planned.templateId) && <SelectItem value={planned.templateId}>{planned.title} · planned for this class</SelectItem>}
                    {options.map(item => <SelectItem key={item.id} value={item.id}>{favorites.ids.has(item.id) ? '★ ' : ''}{item.name}{item.visibility === 'official' ? ' · Official' : ''}</SelectItem>)}
                  </SelectContent>
                </Select>
                {templates.data && options.length === 0 && !planned && <p className="text-sm text-muted-foreground">No workout has movements yet. Build one under Workouts first.</p>}
                {planned && template === planned.templateId && <p className="text-sm text-muted-foreground">This is the workout planned for this class.</p>}
                {planned && template === planned.templateId && !chosen && schedule !== scheduleId && <p role="alert" className="text-sm text-destructive">The planned workout can only be presented for the class it was planned for.</p>}
                {lastNote && (
                  <p className="rounded-lg bg-muted px-3 py-2 text-sm">
                    <span className="font-medium">Last time, {formatClassDay(lastNote.classStart ?? lastNote.createdAt)}{lastNote.feel ? ` · ${FEEL_LABELS[lastNote.feel].toLowerCase()}` : ''}:</span>{' '}
                    <span className="text-muted-foreground">{lastNote.note ?? 'no note written.'}</span>
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="present-class">Class</Label>
                <Select value={schedule} onValueChange={setSchedule}>
                  <SelectTrigger id="present-class" className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_CLASS}>No class (practice run)</SelectItem>
                    {(classes.data ?? []).map(item => <SelectItem key={item.id} value={item.id}>{item.label}</SelectItem>)}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Linking a class records exactly which version was used for it.</p>
              </div>
              {issues.length > 0 && (
                <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
                  <p className="font-medium text-destructive">Finish these before presenting:</p>
                  <ul className="mt-1 list-inside list-disc text-muted-foreground">{issues.slice(0, 4).map(issue => <li key={issue.message}>{issue.message}</li>)}</ul>
                </div>
              )}
              {chosen && mine && issues.length === 0 && chosen.unpublishedChanges && (
                <p className="text-sm text-muted-foreground">Your latest edits will be saved as a new version when you present.</p>
              )}
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" className="h-11" onClick={() => onOpenChange(false)}>Not now</Button>
              <Button className="h-11" disabled={!(chosen || handoff) || issues.length > 0 || start.isPending} onClick={() => start.mutate()}>
                {start.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Monitor className="mr-2 h-4 w-4" />}Load on the studio screen
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
