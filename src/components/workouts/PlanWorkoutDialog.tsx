import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useAuth } from '@/contexts/LazyAuthContext';
import { canEditTemplate, useFavoriteWorkouts, usePlanClassWorkout, useWorkoutTemplates, type ClassPlan } from '@/hooks/useWorkouts';
import { countSteps, validateProgram } from '@/lib/workoutProgram';

const NOTE_LIMIT = 500;

interface PlanWorkoutDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  scheduleId: string | null;
  /** e.g. "KB Strong, Mon, Dec 7 at 6:00 AM" */
  classLabel: string;
  plan: ClassPlan | null;
}

/** Pins a workout and a handoff note to an upcoming class, so whoever runs it (a substitute included) can present it in one tap. */
export function PlanWorkoutDialog({ open, onOpenChange, scheduleId, classLabel, plan }: PlanWorkoutDialogProps) {
  const { user, isAdmin } = useAuth();
  const templates = useWorkoutTemplates();
  const favorites = useFavoriteWorkouts();
  const save = usePlanClassWorkout();
  const [template, setTemplate] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!open) return;
    setTemplate(plan?.templateId ?? '');
    setNote(plan?.note ?? '');
  }, [open, plan]);

  const options = useMemo(
    () => (templates.data ?? [])
      .filter(item => item.status !== 'archived' && countSteps(item.content) > 0)
      .sort((a, b) => Number(favorites.ids.has(b.id)) - Number(favorites.ids.has(a.id))),
    [templates.data, favorites.ids],
  );
  const chosen = options.find(item => item.id === template) ?? null;
  // A plan made with another coach's private workout stays selectable by its title only.
  const handoff = plan && template === plan.templateId && !chosen ? plan : null;
  // Planning an unpublished workout publishes it, so it has to be complete.
  const issues = chosen && !chosen.currentVersionId && canEditTemplate(chosen, user?.id, isAdmin) ? validateProgram(chosen.content) : [];
  const unchanged = Boolean(plan) && template === plan!.templateId && note.trim() === (plan!.note ?? '');
  const submit = (templateId: string | null) => {
    if (save.isPending) return;
    if (scheduleId) save.mutate({ scheduleId, templateId, note }, { onSuccess: () => onOpenChange(false) });
  };

  return (
    <Dialog open={open} onOpenChange={next => { if (!save.isPending) onOpenChange(next); }}>
      <DialogContent className="max-h-[92dvh] max-w-md overflow-y-auto text-foreground">
        <DialogHeader>
          <DialogTitle>Plan the workout</DialogTitle>
          <DialogDescription>{classLabel}. Whoever runs this class sees the plan on their class list and can present it in one tap.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="plan-template">Workout</Label>
            <Select value={template} onValueChange={setTemplate}>
              <SelectTrigger id="plan-template" className="h-11"><SelectValue placeholder={templates.isLoading ? 'Loading workouts…' : 'Choose a workout'} /></SelectTrigger>
              <SelectContent>
                {handoff && <SelectItem value={handoff.templateId}>{handoff.title} · planned</SelectItem>}
                {options.map(item => <SelectItem key={item.id} value={item.id}>{favorites.ids.has(item.id) ? '★ ' : ''}{item.name}{item.visibility === 'official' ? ' · Official' : ''}</SelectItem>)}
              </SelectContent>
            </Select>
            {templates.data && options.length === 0 && !handoff && <p className="text-sm text-muted-foreground">No workout has movements yet. Build one under Workouts first.</p>}
            {chosen?.visibility === 'private' && (
              <p className="text-sm text-muted-foreground">This workout is private. A substitute can present it for this class, but cannot open, edit or copy it.</p>
            )}
            {chosen && chosen.currentVersionId && chosen.unpublishedChanges && (
              <p className="text-sm text-muted-foreground">A substitute presents the last published version. Publish your latest edits if they should be used.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="plan-note">Handoff note (optional)</Label>
            <Textarea id="plan-note" rows={3} maxLength={NOTE_LIMIT} value={note} onChange={event => setNote(event.target.value)} placeholder="e.g. Keep swings two-handed; the 24 kg bells are in the back rack." />
            <p className="text-xs text-muted-foreground">Shown to the coach running this class and to admins. Keep member health details out of it.</p>
          </div>
          {issues.length > 0 && (
            <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p className="font-medium text-destructive">Finish these in the workout before planning it:</p>
              <ul className="mt-1 list-inside list-disc text-muted-foreground">{issues.slice(0, 4).map(issue => <li key={issue.message}>{issue.message}</li>)}</ul>
            </div>
          )}
        </div>
        <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between sm:space-x-0">
          {plan
            ? <Button loading={save.isPending && save.variables?.templateId === null} loadingText="Removing…" variant="ghost" className="h-11 text-destructive hover:text-destructive" disabled={save.isPending} onClick={() => submit(null)}>Remove plan</Button>
            : <span />}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" className="h-11" disabled={save.isPending} onClick={() => onOpenChange(false)}>Not now</Button>
            <Button loading={save.isPending && save.variables?.templateId !== null} loadingText="Saving…" className="h-11" disabled={!template || issues.length > 0 || unchanged || save.isPending} onClick={() => submit(template)}>
              Save plan
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
