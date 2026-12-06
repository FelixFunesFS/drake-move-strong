import { useEffect, useId, useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { ArrowDown, ArrowUp, ChevronDown, Copy, GripVertical, Plus, Replace, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { complexLabel, doseLabel, LIMITS, loadLabel, MODE_LABELS, MODE_ORDER, type ProgramStep, type RoundMatrixRow, type StepMode } from '@/lib/workoutProgram';

/** Fills in what a timer type needs when the coach switches to it, keeping anything already entered. */
function withModeDefaults(step: ProgramStep, mode: StepMode): Partial<ProgramStep> {
  switch (mode) {
    case 'sets': return { mode, sets: step.sets ?? 3, reps: step.reps || '5', restSeconds: step.restSeconds ?? 60 };
    case 'ladder': return { mode, ladder: step.ladder || '1, 2, 3', sets: step.sets ?? 3, restSeconds: step.restSeconds ?? 60 };
    case 'emom': return { mode, reps: step.reps || '10 reps', rounds: step.rounds ?? 10, workSeconds: 60, prepSeconds: step.prepSeconds ?? 10 };
    case 'time': return { mode, workSeconds: step.workSeconds || 30, restSeconds: step.restSeconds ?? 30, rounds: step.rounds ?? 4 };
    default: return { mode };
  }
}

function NumberField({ label, value, onChange, min, max, suffix, hint }: {
  label: string; value: number | null | undefined; onChange: (value: number | null) => void; min: number; max: number; suffix?: string; hint?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input id={id} type="number" inputMode="numeric" min={min} max={max} value={value ?? ''} className={cn('h-11', suffix && 'pr-12')}
          onChange={event => onChange(event.target.value === '' ? null : Math.round(Number(event.target.value)))} aria-describedby={hint ? `${id}-hint` : undefined} />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{suffix}</span>}
      </div>
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function TextField({ label, value, onChange, placeholder, maxLength, hint }: {
  label: string; value: string | null | undefined; onChange: (value: string) => void; placeholder?: string; maxLength: number; hint?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} value={value ?? ''} onChange={event => onChange(event.target.value)} placeholder={placeholder} maxLength={maxLength} className="h-11" aria-describedby={hint ? `${id}-hint` : undefined} />
      {hint && <p id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Loads keep their position, so a blank between commas means "use the general load" for that round. */
const parseLoads = (text: string) => {
  const loads = text.split(',').map(load => load.trim()).slice(0, LIMITS.loadSequence);
  while (loads.length > 0 && !loads[loads.length - 1]) loads.pop();
  return loads;
};
const parseParts = (text: string) => text.split(/[,+]/).map(part => part.trim()).filter(Boolean);

/** A list typed as free text. The text stays exactly as typed, so spaces and commas never jump under the cursor. */
function ListField({ items, parse, onChange, ...field }: {
  label: string; items: string[] | null | undefined; parse: (text: string) => string[]; onChange: (items: string[] | null) => void;
  placeholder?: string; maxLength: number; hint?: string;
}) {
  const saved = (items ?? []).join(', ');
  const [text, setText] = useState(saved);
  // Follow a change made elsewhere without overwriting what is being typed.
  useEffect(() => { setText(current => (parse(current).join(', ') === saved ? current : saved)); }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  return <TextField {...field} value={text} onChange={value => { setText(value); const next = parse(value); onChange(next.length > 0 ? next : null); }} />;
}

const parseMatrixReps = (text: string) => text.split(',').map(part => part.trim()).filter(Boolean).slice(0, LIMITS.matrixRounds);

function MatrixRepsInput({ reps, onChange, ariaLabel }: { reps: string[]; onChange: (reps: string[]) => void; ariaLabel: string }) {
  const saved = reps.join(', ');
  const [text, setText] = useState(saved);
  useEffect(() => { setText(current => (parseMatrixReps(current).join(', ') === saved ? current : saved)); }, [saved]);
  return (
    <Input aria-label={ariaLabel} value={text} maxLength={LIMITS.matrixRounds * (LIMITS.matrixRep + 2)} placeholder="10, 9, 10" className="h-10"
      onChange={event => { const value = event.target.value; setText(value); onChange(parseMatrixReps(value)); }} />
  );
}

interface StepEditorProps {
  step: ProgramStep;
  open: boolean;
  issues: string[];
  canMoveUp: boolean;
  canMoveDown: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<ProgramStep>) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onSwap: () => void;
}

/** One movement in a block: a compact row that opens into dose, timer, cue and regression fields. */
export function StepEditor({ step, open, issues, canMoveUp, canMoveDown, onToggle, onChange, onMove, onDuplicate, onRemove, onSwap }: StepEditorProps) {
  const drag = useDragControls();
  const panelId = useId();
  const [cue, setCue] = useState('');
  const dose = doseLabel(step);
  const load = loadLabel(step);
  const changeProgression = (patch: Partial<NonNullable<ProgramStep['repProgression']>>) => {
    if (!step.repProgression) return;
    onChange({ repProgression: { ...step.repProgression, ...patch } });
  };
  const sides = step.sides === 'each';
  const label = step.name.trim() || 'movement';
  const addCue = () => {
    const next = cue.trim().slice(0, LIMITS.cue);
    if (!next || step.cues.length >= LIMITS.cues) return;
    onChange({ cues: [...step.cues, next] });
    setCue('');
  };

  return (
    <Reorder.Item value={step} dragListener={false} dragControls={drag} as="li"
      className={cn('rounded-xl border bg-background', issues.length > 0 && 'border-destructive/50')}>
      <div className="flex items-center gap-1 p-1.5 pl-1">
        <button type="button" tabIndex={-1} aria-hidden onPointerDown={event => drag.start(event)}
          className="hidden h-11 w-7 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground active:cursor-grabbing md:flex">
          <GripVertical className="h-4 w-4" />
        </button>
        <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panelId}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="min-w-0 flex-1">
            <span className={cn('block truncate font-medium', !step.name.trim() && 'italic text-muted-foreground')}>{step.name.trim() || 'Unnamed movement'}</span>
            <span className="block truncate text-xs text-muted-foreground">{[complexLabel(step), dose, load].filter(Boolean).join(' · ') || MODE_LABELS[step.mode].label}</span>
          </span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />
        </button>
        <Button type="button" variant="ghost" size="icon" className="h-11 w-9 shrink-0" disabled={!canMoveUp} onClick={() => onMove(-1)} aria-label={`Move ${label} up`}><ArrowUp className="h-4 w-4" /></Button>
        <Button type="button" variant="ghost" size="icon" className="h-11 w-9 shrink-0" disabled={!canMoveDown} onClick={() => onMove(1)} aria-label={`Move ${label} down`}><ArrowDown className="h-4 w-4" /></Button>
      </div>

      {issues.length > 0 && (
        <ul className="space-y-0.5 px-4 pb-2 text-sm text-destructive" role="alert">{issues.map(message => <li key={message}>{message}</li>)}</ul>
      )}

      {open && (
        <div id={panelId} className="space-y-4 border-t p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <TextField label="Movement" value={step.name} onChange={name => onChange({ name })} maxLength={LIMITS.name} />
              <Button type="button" variant="link" className="h-auto p-0 text-sm" onClick={onSwap}><Replace className="mr-1.5 h-3.5 w-3.5" />Choose from the library</Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${panelId}-mode`}>Timer type</Label>
              <Select value={step.mode} onValueChange={mode => onChange(withModeDefaults(step, mode as StepMode))}>
                <SelectTrigger id={`${panelId}-mode`} className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>{MODE_ORDER.map(mode => <SelectItem key={mode} value={mode}>{MODE_LABELS[mode].label}</SelectItem>)}</SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{MODE_LABELS[step.mode].hint}</p>
            </div>
          </div>

          <ListField label="Complex: movements in order (optional)" items={step.parts} parse={parseParts} onChange={parts => onChange({ parts })}
            placeholder="2 cleans, 1 press, 3 front squats" maxLength={LIMITS.parts * (LIMITS.part + 2)}
            hint={`For movements done back to back as one unit, up to ${LIMITS.parts}, separated by commas. The studio screen shows the order under the name. Leave blank for a single movement.`} />

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {step.mode === 'sets' && <>
              <NumberField label="Sets" value={step.sets} onChange={sets => onChange({ sets })} min={1} max={50} />
              <TextField label="Reps" value={step.reps} onChange={reps => onChange({ reps })} placeholder="5" maxLength={24} />
              <NumberField label="Rest between sets" value={step.restSeconds} onChange={restSeconds => onChange({ restSeconds })} min={0} max={3600} suffix="sec" />
            </>}
            {step.mode === 'ladder' && <>
              <div className="col-span-2 space-y-1.5 sm:col-span-3">
                <Label htmlFor={`${panelId}-ladder-format`}>Round format</Label>
                <Select value={step.roundMatrix && step.roundMatrix.length > 0 ? 'matrix' : 'rungs'} onValueChange={format => {
                  if (format === 'rungs') {
                    onChange({ roundMatrix: null, ladder: step.ladder || '2, 4, 6, 4, 2' });
                  } else {
                    const starter: RoundMatrixRow[] = (step.parts && step.parts.length > 0)
                      ? step.parts.slice(0, LIMITS.matrixRows).map(part => ({ name: part, reps: ['10', '8', '6'] }))
                      : [
                          { name: 'Swings', reps: ['10', '9', '10'] },
                          { name: 'Squats', reps: ['2', '1', '2'] },
                          { name: 'Clean & Press', reps: ['3', '2', '3'] },
                        ];
                    onChange({ roundMatrix: starter, ladder: null });
                  }
                }}>
                  <SelectTrigger id={`${panelId}-ladder-format`} className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rungs">Single movement (rungs, e.g. 2, 4, 6, 4, 2)</SelectItem>
                    <SelectItem value="matrix">Multi-movement rounds (each movement has its own reps)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {step.roundMatrix && step.roundMatrix.length > 0 ? (
                <div className="col-span-2 space-y-2.5 rounded-lg border bg-surface-1 p-3 sm:col-span-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-muted-foreground">Enter each movement and its reps per round separated by commas (same number of rounds for each).</p>
                  </div>
                  <div className="space-y-2">
                    {step.roundMatrix.map((row, rowIndex) => (
                      <div key={rowIndex} className="grid grid-cols-[1fr_1fr_auto] items-center gap-2">
                        <Input aria-label={`Movement ${rowIndex + 1}`} value={row.name} maxLength={LIMITS.matrixName} placeholder="Swings" className="h-10"
                          onChange={event => {
                            const next = step.roundMatrix!.map((item, i) => i === rowIndex ? { ...item, name: event.target.value } : item);
                            onChange({ roundMatrix: next });
                          }} />
                        <MatrixRepsInput ariaLabel={`Reps per round for ${row.name || `movement ${rowIndex + 1}`}`} reps={row.reps}
                          onChange={reps => {
                            const next = step.roundMatrix!.map((item, i) => i === rowIndex ? { ...item, reps } : item);
                            onChange({ roundMatrix: next });
                          }} />
                        <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" disabled={step.roundMatrix!.length <= 1}
                          aria-label={`Remove ${row.name || `movement ${rowIndex + 1}`}`}
                          onClick={() => onChange({ roundMatrix: step.roundMatrix!.filter((_, i) => i !== rowIndex) })}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  {step.roundMatrix.length < LIMITS.matrixRows && (
                    <Button type="button" variant="outline" size="sm" className="h-9"
                      onClick={() => {
                        const cols = Math.max(1, step.roundMatrix![0]?.reps.length ?? 3);
                        onChange({ roundMatrix: [...step.roundMatrix!, { name: '', reps: Array.from({ length: cols }, () => '5') }] });
                      }}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" />Add movement
                    </Button>
                  )}
                </div>
              ) : (
                <TextField label="Rungs or pyramid" value={step.ladder} onChange={ladder => onChange({ ladder })} placeholder="2, 4, 6, 4, 2" maxLength={40} hint="Pyramid by weight? Repeat the reps: 5, 5, 5." />
              )}
              <NumberField label="Times through" value={step.sets} onChange={sets => onChange({ sets })} min={LIMITS.sets[0]} max={LIMITS.sets[1]} />
              <NumberField label="Rest between ladders" value={step.restSeconds} onChange={restSeconds => onChange({ restSeconds })} min={LIMITS.restSeconds[0]} max={LIMITS.restSeconds[1]} suffix="sec" />
            </>}
            {step.mode === 'emom' && <>
              <div className="col-span-2 space-y-1.5 sm:col-span-3">
                <Label htmlFor={`${panelId}-rep-scheme`}>Rep scheme</Label>
                <Select value={step.repProgression ? 'progressive' : 'fixed'} onValueChange={scheme => {
                  if (scheme === 'fixed') {
                    const progression = step.repProgression;
                    onChange({ repProgression: null, reps: step.reps || (progression ? `${progression.start} ${progression.unit}` : '10 reps') });
                  } else {
                    const match = step.reps?.trim().match(/^(\d{1,2})(?:\s+(.+))?$/);
                    onChange({ repProgression: { start: Number(match?.[1] ?? 10), step: 2, unit: match?.[2] || 'reps' } });
                  }
                }}>
                  <SelectTrigger id={`${panelId}-rep-scheme`} className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">Same reps every interval</SelectItem>
                    <SelectItem value="progressive">Increase or decrease reps</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {step.repProgression ? <>
                <NumberField label="Starting reps" value={step.repProgression.start} onChange={start => changeProgression({ start: start ?? 0 })} min={LIMITS.progressionStart[0]} max={LIMITS.progressionStart[1]} />
                <NumberField label="Change each interval" value={step.repProgression.step} onChange={change => changeProgression({ step: change ?? 0 })} min={LIMITS.progressionStep[0]} max={LIMITS.progressionStep[1]} hint="Example: 2 builds up; -2 comes down." />
                <TextField label="Reps label" value={step.repProgression.unit} onChange={unit => changeProgression({ unit })} placeholder="reps" maxLength={LIMITS.progressionUnit} />
              </> : <TextField label="Work each interval" value={step.reps} onChange={reps => onChange({ reps })} placeholder="10 swings" maxLength={24} />}
              <NumberField label="Every" value={step.workSeconds} onChange={workSeconds => onChange({ workSeconds })} min={1} max={3600} suffix="sec" hint="60 = every minute" />
              <NumberField label="Intervals" value={step.rounds} onChange={rounds => onChange({ rounds })} min={1} max={100} />
            </>}
            {step.mode === 'time' && <>
              <NumberField label="Work" value={step.workSeconds} onChange={workSeconds => onChange({ workSeconds })} min={1} max={3600} suffix="sec" />
              <NumberField label="Rest between rounds" value={step.restSeconds} onChange={restSeconds => onChange({ restSeconds })} min={0} max={3600} suffix="sec" />
              <NumberField label="Rounds" value={step.rounds} onChange={rounds => onChange({ rounds })} min={1} max={100} />
            </>}
            {step.mode === 'open' && <div className="col-span-2">
              <TextField label="Wording on screen" value={step.reps} onChange={reps => onChange({ reps })} placeholder="Easy pace, nasal breathing" maxLength={40} />
            </div>}
            {(step.mode === 'emom' || step.mode === 'time') && (
              <NumberField label="Get-ready countdown" value={step.prepSeconds} onChange={prepSeconds => onChange({ prepSeconds })} min={0} max={120} suffix="sec" />
            )}
            {step.mode !== 'emom' && step.mode !== 'time' && (
              <NumberField label="Time cap (optional)" value={step.capSeconds} onChange={capSeconds => onChange({ capSeconds })} min={0} max={7200} suffix="sec" hint={step.mode === 'ladder' ? 'Makes it self-paced: one countdown with every rung on screen. Leave blank to lead the room rung by rung.' : 'Counts down instead of up'} />
            )}
            {step.mode === 'time' && sides && (
              <NumberField label="Switch sides" value={step.switchSeconds} onChange={switchSeconds => onChange({ switchSeconds })} min={0} max={120} suffix="sec" />
            )}
          </div>

          {(step.mode === 'ladder' || step.mode === 'emom') && (
            <ListField
              label={step.mode === 'ladder' ? 'Load by rung (optional)' : 'Load by interval (optional)'}
              items={step.loadSequence} parse={parseLoads} onChange={loadSequence => onChange({ loadSequence })}
              placeholder={step.mode === 'ladder' ? '16 kg, 20 kg, 24 kg, 20 kg, 16 kg' : '16 kg, 20 kg, 24 kg'}
              maxLength={LIMITS.loadSequence * (LIMITS.load + 2)}
              hint="Separate loads with commas. The sequence repeats with each ladder; later EMOM intervals use the general load guidance below."
            />
          )}

          {step.mode !== 'emom' && step.mode !== 'open' && (
            <div className="flex min-h-11 items-center gap-3">
              <Switch id={`${panelId}-sides`} checked={sides} onCheckedChange={checked => onChange({ sides: checked ? 'each' : 'none' })} />
              <Label htmlFor={`${panelId}-sides`} className="cursor-pointer">One side at a time (left, then right)</Label>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`${panelId}-cue`}>Cues on screen <span className="font-normal text-muted-foreground">({step.cues.length} of {LIMITS.cues})</span></Label>
            {step.cues.length > 0 && (
              <ul className="flex flex-wrap gap-1.5">
                {step.cues.map((text, index) => (
                  <li key={`${text}-${index}`} className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pl-3 pr-1 text-sm">
                    {text}
                    <button type="button" onClick={() => onChange({ cues: step.cues.filter((_, other) => other !== index) })} aria-label={`Remove cue: ${text}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {step.cues.length < LIMITS.cues && (
              <div className="flex gap-2">
                <Input id={`${panelId}-cue`} value={cue} onChange={event => setCue(event.target.value)} maxLength={LIMITS.cue} placeholder="Pack the shoulder" className="h-11"
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addCue(); } }} />
                <Button type="button" variant="outline" className="h-11" onClick={addCue} disabled={!cue.trim()}>Add</Button>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="General load guidance (optional)" value={step.load} onChange={load => onChange({ load })} placeholder="A bell you can press 8 times" maxLength={LIMITS.load} hint="A range for the group, never one member's weight. Also fills rounds without a specific load." />
            <TextField label="Easier option (optional)" value={step.regression} onChange={regression => onChange({ regression })} placeholder="Half-kneeling press" maxLength={80} hint="For your reference and the member's own screen." />
          </div>
          <TextField label="When to stop (optional)" value={step.stop} onChange={stop => onChange({ stop })} placeholder="Stop the set when speed or position changes." maxLength={80} />

          <div className="flex flex-wrap gap-2 border-t pt-3">
            <Button type="button" variant="outline" size="sm" className="h-10" onClick={onDuplicate}><Copy className="mr-1.5 h-4 w-4" />Duplicate</Button>
            <Button type="button" variant="ghost" size="sm" className="h-10 text-destructive hover:text-destructive" onClick={onRemove}><Trash2 className="mr-1.5 h-4 w-4" />Remove</Button>
          </div>
        </div>
      )}
    </Reorder.Item>
  );
}
