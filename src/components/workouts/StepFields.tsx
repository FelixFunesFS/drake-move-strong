import { useEffect, useId, useState, type ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { LIMITS } from '@/lib/workoutProgram';

/**
 * A builder field is always in one of three states a coach can tell apart at a glance:
 * empty (a blank box, with examples outside it), suggested (dashed edge and a tag: the app filled it in)
 * and entered (solid edge, bold value). Sample values never sit inside the box.
 */
export const SUGGESTED_INPUT = 'border-dashed border-tide font-normal';

/** Marks a value the app filled in. `plain` leaves out the spoken explanation, for legends and summaries. */
export function SuggestedTag({ id, label = 'Suggested', plain, className }: { id?: string; label?: string; plain?: boolean; className?: string }) {
  return (
    <span id={id} className={cn('inline-flex shrink-0 items-center rounded-full bg-highlight px-2 py-0.5 text-[11px] font-semibold uppercase leading-4 tracking-wide text-highlight-foreground', className)}>
      {label}{!plain && <span className="sr-only"> starting value. Keep it or type over it.</span>}
    </span>
  );
}

interface FieldAids {
  label: string;
  hint?: string;
  /** Filled in by the app and not yet changed by the coach. */
  suggested?: boolean;
}

const describedBy = (id: string, hint?: string, suggested?: boolean) => [hint && `${id}-hint`, suggested && `${id}-tag`].filter(Boolean).join(' ') || undefined;

function FieldShell({ id, label, hint, suggested, children }: FieldAids & { id: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex min-h-5 items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {suggested && <SuggestedTag id={`${id}-tag`} />}
      </div>
      {children}
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** One-tap values offered while a field is empty: buttons beside the box, never text inside it. */
function QuickPicks<T extends string | number>({ label, options, onPick }: { label: string; options: readonly (readonly [string, T])[]; onPick: (value: T) => void }) {
  return (
    <div role="group" aria-label={`Quick picks for ${label}`} className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-muted-foreground" aria-hidden>Tap to use</span>
      {options.map(([text, value]) => (
        <button key={text} type="button" onClick={() => onPick(value)} aria-label={`Use ${text}`}
          className="min-h-9 rounded-full border border-input bg-background px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-tide hover:bg-highlight hover:text-highlight-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none">
          {text}
        </button>
      ))}
    </div>
  );
}

export function NumberField({ label, value, onChange, min, max, suffix, hint, suggested, picks }: FieldAids & {
  value: number | null | undefined; onChange: (value: number | null) => void; min: number; max: number; suffix?: string;
  /** Friendly shortcuts such as "10 min" for 600 seconds. */
  picks?: readonly (readonly [string, number])[];
}) {
  const id = useId();
  return (
    <FieldShell id={id} label={label} hint={hint} suggested={suggested}>
      <div className="relative">
        <Input id={id} type="number" inputMode="numeric" min={min} max={max} value={value ?? ''} className={cn('h-11', suffix && 'pr-12', suggested && SUGGESTED_INPUT)}
          onChange={event => onChange(event.target.value === '' ? null : Math.round(Number(event.target.value)))} aria-describedby={describedBy(id, hint, suggested)} />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{suffix}</span>}
      </div>
      {picks && value == null && <QuickPicks label={label} options={picks} onPick={onChange} />}
    </FieldShell>
  );
}

export function TextField({ label, value, onChange, placeholder, maxLength, hint, suggested, examples }: FieldAids & {
  value: string | null | undefined; onChange: (value: string) => void; placeholder?: string; maxLength: number;
  /** Complete values a coach commonly wants; shown as buttons while the field is empty. */
  examples?: readonly string[];
}) {
  const id = useId();
  const text = value ?? '';
  return (
    <FieldShell id={id} label={label} hint={hint} suggested={suggested}>
      <Input id={id} value={text} onChange={event => onChange(event.target.value)} placeholder={placeholder} maxLength={maxLength}
        onFocus={suggested ? event => event.currentTarget.select() : undefined}
        className={cn('h-11', suggested && SUGGESTED_INPUT)} aria-describedby={describedBy(id, hint, suggested)} />
      {examples && !text.trim() && <QuickPicks label={label} options={examples.map(example => [example, example] as const)} onPick={onChange} />}
    </FieldShell>
  );
}

/** A list typed as free text. The text stays exactly as typed, so spaces and commas never jump under the cursor. */
export function ListField({ items, parse, onChange, ...field }: FieldAids & {
  items: string[] | null | undefined; parse: (text: string) => string[]; onChange: (items: string[] | null) => void;
  maxLength: number; examples?: readonly string[];
}) {
  const saved = (items ?? []).join(', ');
  const [text, setText] = useState(saved);
  // Follow a change made elsewhere without overwriting what is being typed.
  useEffect(() => { setText(current => (parse(current).join(', ') === saved ? current : saved)); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  return <TextField {...field} value={text} onChange={value => { setText(value); const next = parse(value); onChange(next.length > 0 ? next : null); }} />;
}

const parseMatrixReps = (text: string) => text.split(',').map(part => part.trim()).filter(Boolean).slice(0, LIMITS.matrixRounds);

/** Reps for one movement across the rounds, typed as "10, 8, 6". */
export function MatrixRepsInput({ reps, onChange, ariaLabel, className }: { reps: string[]; onChange: (reps: string[]) => void; ariaLabel: string; className?: string }) {
  const saved = reps.join(', ');
  const [text, setText] = useState(saved);
  useEffect(() => { setText(current => (parseMatrixReps(current).join(', ') === saved ? current : saved)); }, [saved]);
  return (
    <Input aria-label={ariaLabel} value={text} maxLength={LIMITS.matrixRounds * (LIMITS.matrixRep + 2)} placeholder="e.g. 10, 8, 6" className={cn('h-10', className)}
      onChange={event => { const value = event.target.value; setText(value); onChange(parseMatrixReps(value)); }} />
  );
}
