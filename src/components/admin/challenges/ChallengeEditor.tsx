import { useEffect, useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InfoTip } from '@/components/ui/info-tip';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { CHALLENGE_ICONS } from '@/components/challenges/kinds';
import { challengeError, challengeKeys } from '@/hooks/useChallenges';
import { supabase } from '@/integrations/supabase/client';
import {
  CHALLENGE_PRESETS, challengePace, daysBetween, draftFromChallenge, draftFromPreset, amountWithUnit, validateChallengeDraft,
  type AdminChallenge, type ChallengeDraft, type DraftErrors,
} from '@/lib/challenges';

interface ChallengeEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The challenge being edited; none for a new one. */
  challenge: AdminChallenge | null;
  today: string;
}

function Field({ id, label, tip, error, className, children }: { id: string; label: string; tip?: string; error?: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-center gap-1">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {tip && <InfoTip tip={tip} label={`About ${label.toLowerCase()}`} className="-my-1" />}
      </div>
      {children}
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
    </div>
  );
}

/** Create or edit a challenge. New ones are saved as drafts; members see nothing until the owner publishes. */
export function ChallengeEditor({ open, onOpenChange, challenge, today }: ChallengeEditorProps) {
  const queryClient = useQueryClient();
  const [presetId, setPresetId] = useState('swings');
  const [draft, setDraft] = useState<ChallengeDraft>(() => draftFromPreset('swings', today));
  const [errors, setErrors] = useState<DraftErrors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setPresetId('swings');
    setDraft(challenge ? draftFromChallenge(challenge) : draftFromPreset('swings', today));
  }, [open, challenge, today]);

  const set = <Key extends keyof ChallengeDraft>(key: Key, value: ChallengeDraft[Key]) => {
    setDraft(current => ({ ...current, [key]: value }));
    setErrors(current => ({ ...current, [key]: undefined }));
  };
  const text = (key: 'title' | 'tagline' | 'unit_one' | 'unit_many' | 'target' | 'quick_add' | 'max_per_day' | 'starts_on' | 'ends_on' | 'reward', props: React.ComponentProps<typeof Input> = {}) => (
    <Input id={`challenge-${key}`} value={draft[key]} onChange={event => set(key, event.target.value)} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? `challenge-${key}-error` : undefined} {...props} />
  );

  const save = useMutation({
    mutationFn: async () => {
      const { errors: found, values } = validateChallengeDraft(draft);
      setErrors(found);
      if (!values) throw new Error('Check the highlighted fields.');
      const { error } = challenge
        ? await supabase.from('challenges').update(values).eq('id', challenge.id)
        : await supabase.from('challenges').insert(values);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(challenge ? 'Challenge updated' : 'Saved as a draft. Publish it when you are ready.');
      void queryClient.invalidateQueries({ queryKey: challengeKeys.all });
      onOpenChange(false);
    },
    onError: error => { toast.error(challengeError(error)); },
  });

  // A plain-language read-back of the numbers, so a wrong goal or date is obvious before saving.
  const checked = validateChallengeDraft(draft).values;
  const summary = checked
    ? `${daysBetween(checked.starts_on, checked.ends_on) + 1} days · about ${amountWithUnit(checked, challengePace(checked, null, checked.starts_on).dailyTarget)} a day to reach ${amountWithUnit(checked, checked.target)}`
    : 'Fill in the goal and dates to see the daily pace.';
  const joined = challenge?.participants ?? 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-hero text-2xl uppercase tracking-normal">{challenge ? 'Edit challenge' : 'New challenge'}</DialogTitle>
          <DialogDescription>{challenge ? 'Changes show to members as soon as you save.' : 'Start from a ready-made challenge, then make it yours. It stays a draft until you publish it.'}</DialogDescription>
        </DialogHeader>

        {!challenge && (
          <div role="radiogroup" aria-label="Start from" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {CHALLENGE_PRESETS.map(preset => {
              const Icon = CHALLENGE_ICONS[preset.kind];
              const selected = presetId === preset.id;
              return (
                <button
                  key={preset.id} type="button" role="radio" aria-checked={selected}
                  onClick={() => { setPresetId(preset.id); setDraft(draftFromPreset(preset.id, today)); setErrors({}); }}
                  className={cn('flex min-h-20 flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors', selected ? 'border-tide bg-highlight text-highlight-foreground' : 'bg-card hover:bg-muted')}
                >
                  <Icon className="h-5 w-5" aria-hidden />
                  <span className="text-sm font-semibold leading-tight">{preset.label}</span>
                  <span className={cn('text-xs', selected ? 'opacity-80' : 'text-muted-foreground')}>{preset.hint}</span>
                </button>
              );
            })}
          </div>
        )}

        {joined > 0 && (
          <p role="status" className="rounded-lg bg-muted p-3 text-sm">{joined} {joined === 1 ? 'member has' : 'members have'} joined. Changing the goal moves the finish line for everyone, and the dates cannot be moved past entries already logged.</p>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="challenge-title" label="Name" error={errors.title} className="sm:col-span-2">{text('title', { maxLength: 80, placeholder: '10,000 Swing Challenge' })}</Field>
          <Field id="challenge-tagline" label="Short line" tip="One sentence under the name on the member's challenge card." error={errors.tagline} className="sm:col-span-2">{text('tagline', { maxLength: 140 })}</Field>
          <Field id="challenge-description" label="What counts" tip="The rules in plain words: what counts, where it can be done and any safety note. Shown under “How it works”." error={errors.description} className="sm:col-span-2">
            <Textarea id="challenge-description" rows={4} maxLength={2000} value={draft.description} onChange={event => set('description', event.target.value)} />
          </Field>

          <Field id="challenge-target" label="Goal" tip="The total each member is working toward." error={errors.target}>{text('target', { inputMode: 'decimal' })}</Field>
          <div className="grid grid-cols-2 gap-3">
            <Field id="challenge-unit_one" label="One is a" error={errors.unit_one}>{text('unit_one', { maxLength: 24, placeholder: 'swing' })}</Field>
            <Field id="challenge-unit_many" label="Several are" error={errors.unit_many}>{text('unit_many', { maxLength: 24, placeholder: 'swings' })}</Field>
          </div>

          <Field id="challenge-decimals" label="Counted in" tip="Whole numbers suit reps and minutes. Use one decimal for miles so 2.5 can be logged.">
            <Select value={String(draft.decimals)} onValueChange={value => set('decimals', Number(value))}>
              <SelectTrigger id="challenge-decimals"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Whole numbers (250)</SelectItem>
                <SelectItem value="1">One decimal (2.5)</SelectItem>
                <SelectItem value="2">Two decimals (2.25)</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field id="challenge-max_per_day" label="Most in one day" tip="A safety net for typing mistakes, such as 5000 instead of 500. A member cannot log more than this for a single day." error={errors.max_per_day}>{text('max_per_day', { inputMode: 'decimal' })}</Field>

          <Field id="challenge-quick_add" label="Quick-add buttons" tip="Up to four amounts members can log with one tap, separated by commas." error={errors.quick_add} className="sm:col-span-2">{text('quick_add', { placeholder: '50, 100, 250' })}</Field>

          <Field id="challenge-starts_on" label="Starts" error={errors.starts_on}>{text('starts_on', { type: 'date' })}</Field>
          <Field id="challenge-ends_on" label="Ends" tip="The last day that counts. Members can still add missed entries for 3 days after it." error={errors.ends_on}>{text('ends_on', { type: 'date', min: draft.starts_on })}</Field>
          <p className="rounded-lg bg-surface-2 p-3 text-sm sm:col-span-2" aria-live="polite">{summary}</p>

          <Field id="challenge-reward" label="For finishers" tip="Optional. What a finisher gets: a patch, a shirt, their name on the wall. Leave empty if there is no reward." error={errors.reward} className="sm:col-span-2">{text('reward', { maxLength: 200, placeholder: 'A Drake Fitness finisher patch' })}</Field>

          <div className="flex items-center justify-between gap-4 rounded-lg border p-3 sm:col-span-2">
            <label htmlFor="challenge-board" className="text-sm">
              <span className="font-medium">Show member names on the studio board</span>
              <span className="block text-xs text-muted-foreground">First name and last initial, only for members who agree. When off, members see only the studio total.</span>
            </label>
            <Switch id="challenge-board" checked={draft.show_board} onCheckedChange={value => set('show_board', value)} />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button loading={save.isPending} loadingText="Saving…" disabled={save.isPending} onClick={() => save.mutate()}>{challenge ? 'Save changes' : 'Save draft'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
