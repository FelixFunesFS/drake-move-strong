import { useId, useState } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { ArrowDown, ArrowUp, ChevronDown, Copy, GripVertical, Library, Plus, Replace, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import {
  blankMatrix, complexLabel, doseLabel, LIMITS, loadLabel, MATRIX_EXAMPLE, MODE_LABELS, MODE_ORDER, modeDefaults, shortDuration, starterFields,
  type ProgramStep, type RoundMatrixRow, type StarterField, type StepMode,
} from '@/lib/workoutProgram';
import { ListField, MatrixRepsInput, NumberField, SUGGESTED_INPUT, SuggestedTag, TextField } from './StepFields';

/** Loads keep their position, so a blank between commas means "use the general load" for that round. */
const parseLoads = (text: string) => {
  const loads = text.split(',').map(load => load.trim()).slice(0, LIMITS.loadSequence);
  while (loads.length > 0 && !loads[loads.length - 1]) loads.pop();
  return loads;
};
const parseParts = (text: string) => text.split(/[,+]/).map(part => part.trim()).filter(Boolean);

/** The suggestible fields each timer type shows, so a hidden field never keeps a step marked as unreviewed. */
const MODE_FIELDS: Record<StepMode, StarterField[]> = {
  sets: ['sets', 'reps', 'restSeconds', 'stop'],
  ladder: ['sets', 'restSeconds', 'stop'],
  emom: ['reps', 'repProgression', 'workSeconds', 'rounds', 'prepSeconds', 'stop'],
  time: ['workSeconds', 'restSeconds', 'rounds', 'prepSeconds', 'switchSeconds', 'stop'],
  open: ['reps', 'stop'],
};
const CAP_PICKS = [['5 min', 300], ['10 min', 600], ['12 min', 720], ['15 min', 900]] as const;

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
  /** Fill a multi-movement round card from the library, several at once. */
  onPickRows?: () => void;
  /** Added in this visit: its starting dose is marked Suggested until the coach changes or keeps it. */
  fresh?: boolean;
}

/** One movement in a block: a compact row that opens into dose, timer, cue and regression fields. */
export function StepEditor({ step, open, issues, canMoveUp, canMoveDown, onToggle, onChange: save, onMove, onDuplicate, onRemove, onSwap, onPickRows, fresh }: StepEditorProps) {
  const drag = useDragControls();
  const panelId = useId();
  const [cue, setCue] = useState('');
  const [suggested, setSuggested] = useState<ReadonlySet<StarterField>>(() => new Set(fresh ? starterFields(step) : []));
  const [exampleRounds, setExampleRounds] = useState(false);
  const dose = doseLabel(step);
  const load = loadLabel(step);
  const sides = step.sides === 'each';
  /** A coach's edit: every field it touches stops being a suggestion. */
  const onChange = (patch: Partial<ProgramStep>) => {
    setSuggested(current => {
      const touched = Object.keys(patch).filter(key => current.has(key as StarterField));
      return touched.length === 0 ? current : new Set([...current].filter(field => !touched.includes(field)));
    });
    save(patch);
  };
  /** A value the app fills in: saved like any other, and marked until the coach changes or keeps it. */
  const suggest = (patch: Partial<ProgramStep>, fields: StarterField[]) => {
    setSuggested(current => new Set([...[...current].filter(field => !(field in patch)), ...fields]));
    save(patch);
  };
  const pending = MODE_FIELDS[step.mode].filter(field => suggested.has(field)
    && (field !== 'reps' || step.mode !== 'emom' || !step.repProgression)
    && (field !== 'repProgression' || Boolean(step.repProgression))
    && (field !== 'switchSeconds' || sides));
  const mark = (field: StarterField) => pending.includes(field);
  const changeProgression = (patch: Partial<NonNullable<ProgramStep['repProgression']>>) => {
    if (!step.repProgression) return;
    onChange({ repProgression: { ...step.repProgression, ...patch } });
  };
  const matrix = step.roundMatrix && step.roundMatrix.length > 0 ? step.roundMatrix : null;
  const changeMatrix = (rows: RoundMatrixRow[]) => { setExampleRounds(false); save({ roundMatrix: rows }); };
  const roundCounts = (matrix ?? []).map(row => row.reps.length);
  const unevenRounds = new Set(roundCounts).size > 1;
  const matrixBlank = (matrix ?? []).every(row => !row.name.trim() && row.reps.length === 0);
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
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="min-w-0 truncate">{[complexLabel(step), dose, load].filter(Boolean).join(' · ') || MODE_LABELS[step.mode].label}</span>
              {pending.length > 0 && <SuggestedTag plain />}
            </span>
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
          {pending.length > 0 && (
            <div role="note" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-lg border border-dashed border-tide px-3 py-2 text-sm">
              <p className="min-w-0 flex-1 basis-48"><SuggestedTag plain className="mr-1.5" />values were filled in to get you started. Keep them or type over them.</p>
              <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => setSuggested(new Set())}>Keep all</Button>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <TextField label="Movement" value={step.name} onChange={name => onChange({ name })} maxLength={LIMITS.name} placeholder="Movement name" />
              <Button type="button" variant="link" className="h-auto p-0 text-sm" onClick={onSwap}><Replace className="mr-1.5 h-3.5 w-3.5" />Choose from the library</Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${panelId}-mode`}>Timer type</Label>
              <Select value={step.mode} onValueChange={mode => { const next = modeDefaults(step, mode as StepMode); suggest(next.patch, next.suggested); }}>
                <SelectTrigger id={`${panelId}-mode`} className="h-11"><SelectValue /></SelectTrigger>
                <SelectContent>{MODE_ORDER.map(mode => <SelectItem key={mode} value={mode}>{MODE_LABELS[mode].label}</SelectItem>)}</SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{MODE_LABELS[step.mode].hint}</p>
            </div>
          </div>

          <ListField label="Complex: movements in order (optional)" items={step.parts} parse={parseParts} onChange={parts => onChange({ parts })}
            maxLength={LIMITS.parts * (LIMITS.part + 2)}
            hint={`Movements done back to back as one unit, up to ${LIMITS.parts}, separated by commas, for example: 2 cleans, 1 press, 3 front squats. The studio screen shows the order under the name. Leave blank for a single movement.`} />

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            {step.mode === 'sets' && <>
              <NumberField label="Sets" value={step.sets} onChange={sets => onChange({ sets })} min={1} max={50} suggested={mark('sets')} />
              <TextField label="Reps" value={step.reps} onChange={reps => onChange({ reps })} maxLength={24} suggested={mark('reps')} examples={['5', '8', '10', '12']} />
              <NumberField label="Rest between sets" value={step.restSeconds} onChange={restSeconds => onChange({ restSeconds })} min={0} max={3600} suffix="sec" suggested={mark('restSeconds')} />
            </>}
            {step.mode === 'ladder' && <>
              <div className="col-span-2 space-y-1.5 sm:col-span-3">
                <Label htmlFor={`${panelId}-ladder-format`}>Round format</Label>
                <Select value={matrix ? 'matrix' : 'rungs'} onValueChange={format => {
                  setExampleRounds(false);
                  save(format === 'rungs' ? { roundMatrix: null } : { roundMatrix: blankMatrix(step.parts), ladder: null });
                }}>
                  <SelectTrigger id={`${panelId}-ladder-format`} className="h-11"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="rungs">Single movement (rungs, e.g. 2, 4, 6, 4, 2)</SelectItem>
                    <SelectItem value="matrix">Multi-movement rounds (each movement has its own reps)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {matrix ? (
                <div className="col-span-2 space-y-2.5 rounded-lg border bg-surface-1 p-3 sm:col-span-3">
                  {exampleRounds && (
                    <div role="note" className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md border border-dashed border-tide px-3 py-2 text-sm">
                      <p className="min-w-0 flex-1 basis-48"><SuggestedTag plain label="Example" className="mr-1.5" />These rounds are a sample. Replace them with your own before you publish.</p>
                      <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => changeMatrix(blankMatrix(step.parts))}>Clear example</Button>
                    </div>
                  )}
                  <div className="grid grid-cols-[1fr_1fr_2.5rem] gap-2 text-xs font-medium text-muted-foreground" aria-hidden>
                    <span>Movement</span><span>Reps each round</span>
                  </div>
                  <div className="space-y-2">
                    {matrix.map((row, rowIndex) => (
                      <div key={rowIndex} className="grid grid-cols-[1fr_1fr_2.5rem] items-center gap-2">
                        <Input aria-label={`Movement ${rowIndex + 1}`} value={row.name} maxLength={LIMITS.matrixName} placeholder="Movement name" className={cn('h-10', exampleRounds && SUGGESTED_INPUT)}
                          onChange={event => changeMatrix(matrix.map((item, i) => (i === rowIndex ? { ...item, name: event.target.value } : item)))} />
                        <MatrixRepsInput ariaLabel={`Reps each round for ${row.name || `movement ${rowIndex + 1}`}`} reps={row.reps} className={exampleRounds ? SUGGESTED_INPUT : undefined}
                          onChange={reps => changeMatrix(matrix.map((item, i) => (i === rowIndex ? { ...item, reps } : item)))} />
                        <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" disabled={matrix.length <= 1}
                          aria-label={`Remove ${row.name || `movement ${rowIndex + 1}`}`}
                          onClick={() => changeMatrix(matrix.filter((_, i) => i !== rowIndex))}>
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <p role="status" className={cn('text-xs', unevenRounds ? 'font-medium text-warning' : 'text-muted-foreground')}>
                    {unevenRounds ? `Rounds per movement: ${roundCounts.join(', ')}. Every movement needs the same number of rounds.`
                      : roundCounts[0] > 0 ? `${roundCounts[0]} round${roundCounts[0] === 1 ? '' : 's'} for every movement.`
                      : 'Type the reps for each round separated by commas, for example 10, 8, 6. Every movement needs the same number of rounds.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {onPickRows && matrix.filter(row => row.name.trim() || row.reps.length > 0).length < LIMITS.matrixRows && (
                      <Button type="button" variant="outline" size="sm" className="h-9" onClick={onPickRows}>
                        <Library className="mr-1.5 h-3.5 w-3.5" />Pick from library
                      </Button>
                    )}
                    {matrix.length < LIMITS.matrixRows && (
                      <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => changeMatrix([...matrix, { name: '', reps: [] }])}>
                        <Plus className="mr-1.5 h-3.5 w-3.5" />Add movement
                      </Button>
                    )}
                    {matrixBlank && (
                      <Button type="button" variant="ghost" size="sm" className="h-9" onClick={() => { save({ roundMatrix: MATRIX_EXAMPLE.map(row => ({ ...row, reps: [...row.reps] })) }); setExampleRounds(true); }}>
                        Show me an example
                      </Button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="col-span-2 sm:col-span-3">
                  <TextField label="Rungs or pyramid" value={step.ladder} onChange={ladder => onChange({ ladder })} maxLength={40} examples={['1, 2, 3', '2, 4, 6, 4, 2', '10, 8, 6', '5, 5, 5']}
                    hint="Reps for each rung, separated by commas. Pyramid by weight? Repeat the reps (5, 5, 5) and set the loads below." />
                </div>
              )}
              <NumberField label="Times through" value={step.sets} onChange={sets => onChange({ sets })} min={LIMITS.sets[0]} max={LIMITS.sets[1]} suggested={mark('sets')} />
              <NumberField label="Rest between ladders" value={step.restSeconds} onChange={restSeconds => onChange({ restSeconds })} min={LIMITS.restSeconds[0]} max={LIMITS.restSeconds[1]} suffix="sec" suggested={mark('restSeconds')} />
            </>}
            {step.mode === 'emom' && <>
              <div className="col-span-2 space-y-1.5 sm:col-span-3">
                <Label htmlFor={`${panelId}-rep-scheme`}>Rep scheme</Label>
                <Select value={step.repProgression ? 'progressive' : 'fixed'} onValueChange={scheme => {
                  if (scheme === 'fixed') {
                    const progression = step.repProgression;
                    suggest({ repProgression: null, reps: step.reps || (progression ? `${progression.start} ${progression.unit}` : '10 reps') }, step.reps ? [] : ['reps']);
                  } else {
                    const match = step.reps?.trim().match(/^(\d{1,2})(?:\s+(.+))?$/);
                    suggest({ repProgression: { start: Number(match?.[1] ?? 10), step: 2, unit: match?.[2] || 'reps' } }, ['repProgression']);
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
                <NumberField label="Starting reps" value={step.repProgression.start} onChange={start => changeProgression({ start: start ?? 0 })} min={LIMITS.progressionStart[0]} max={LIMITS.progressionStart[1]} suggested={mark('repProgression')} />
                <NumberField label="Change each interval" value={step.repProgression.step} onChange={change => changeProgression({ step: change ?? 0 })} min={LIMITS.progressionStep[0]} max={LIMITS.progressionStep[1]} hint="2 builds up by two each interval; -2 comes down." suggested={mark('repProgression')} />
                <TextField label="Reps label" value={step.repProgression.unit} onChange={unit => changeProgression({ unit })} maxLength={LIMITS.progressionUnit} hint="The word after the number, such as reps or swings." suggested={mark('repProgression')} />
              </> : <TextField label="Work each interval" value={step.reps} onChange={reps => onChange({ reps })} maxLength={24} suggested={mark('reps')} examples={['5 reps', '10 reps', '15 reps']} />}
              <NumberField label="Every" value={step.workSeconds} onChange={workSeconds => onChange({ workSeconds })} min={1} max={3600} suffix="sec" hint="60 = every minute" suggested={mark('workSeconds')} />
              <NumberField label="Intervals" value={step.rounds} onChange={rounds => onChange({ rounds })} min={1} max={100} suggested={mark('rounds')} />
            </>}
            {step.mode === 'time' && <>
              <NumberField label="Work" value={step.workSeconds} onChange={workSeconds => onChange({ workSeconds })} min={1} max={3600} suffix="sec" suggested={mark('workSeconds')} />
              <NumberField label="Rest between rounds" value={step.restSeconds} onChange={restSeconds => onChange({ restSeconds })} min={0} max={3600} suffix="sec" suggested={mark('restSeconds')} />
              <NumberField label="Rounds" value={step.rounds} onChange={rounds => onChange({ rounds })} min={1} max={100} suggested={mark('rounds')} />
            </>}
            {step.mode === 'open' && <div className="col-span-2">
              <TextField label="Wording on screen (optional)" value={step.reps} onChange={reps => onChange({ reps })} maxLength={40} suggested={mark('reps')} hint="Shown under the name, for example: Easy pace, nasal breathing." />
            </div>}
            {(step.mode === 'emom' || step.mode === 'time') && (
              <NumberField label="Get-ready countdown" value={step.prepSeconds} onChange={prepSeconds => onChange({ prepSeconds })} min={0} max={120} suffix="sec" suggested={mark('prepSeconds')} />
            )}
            {step.mode === 'ladder' && (
              <fieldset className="col-span-2 space-y-2 sm:col-span-3">
                <legend className="text-sm font-medium">Pacing</legend>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pacing">
                  {([['coach', 'Coach-led', 'Room moves together, round by round'], ['self', 'Self-paced', 'All rounds on screen, one countdown']] as const).map(([key, title, hint]) => {
                    const on = key === 'self' ? Boolean(step.capSeconds) : !step.capSeconds;
                    return (
                      <button key={key} type="button" role="radio" aria-checked={on}
                        onClick={() => { if (!on) onChange({ capSeconds: key === 'self' ? 600 : null }); }}
                        className={cn('min-h-14 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          on ? 'border-primary bg-primary/5 ring-1 ring-primary/40' : 'border-border hover:bg-muted')}>
                        <span className="block text-sm font-semibold">{title}</span>
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
            {step.mode !== 'emom' && step.mode !== 'time' && (step.mode !== 'ladder' || Boolean(step.capSeconds)) && (
              <div className="col-span-2 sm:col-span-3">
                <NumberField label={step.mode === 'ladder' ? 'Time cap' : 'Time cap (optional)'} value={step.capSeconds} onChange={capSeconds => onChange({ capSeconds })} min={0} max={7200} suffix="sec" picks={CAP_PICKS}
                  hint={`${step.capSeconds ? `${shortDuration(step.capSeconds)} on the clock. ` : ''}${step.mode === 'ladder' ? 'Everyone works through every round before the clock runs out.' : 'Counts down instead of up. Leave blank for a stopwatch.'}`} />
              </div>
            )}
            {step.mode === 'time' && sides && (
              <NumberField label="Switch sides" value={step.switchSeconds} onChange={switchSeconds => onChange({ switchSeconds })} min={0} max={120} suffix="sec" suggested={mark('switchSeconds')} />
            )}
          </div>

          {(step.mode === 'ladder' || step.mode === 'emom') && (
            <ListField
              label={step.mode === 'ladder' ? 'Load by rung (optional)' : 'Load by interval (optional)'}
              items={step.loadSequence} parse={parseLoads} onChange={loadSequence => onChange({ loadSequence })}
              maxLength={LIMITS.loadSequence * (LIMITS.load + 2)}
              hint="Separate loads with commas, for example 16 kg, 20 kg, 24 kg. The sequence repeats with each ladder; later EMOM intervals use the general load guidance below."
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
                <Input id={`${panelId}-cue`} value={cue} onChange={event => setCue(event.target.value)} maxLength={LIMITS.cue} placeholder="Type a cue, then Add" aria-describedby={`${panelId}-cue-hint`} className="h-11"
                  onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); addCue(); } }} />
                <Button type="button" variant="outline" className="h-11" onClick={addCue} disabled={!cue.trim()}>Add</Button>
              </div>
            )}
            <p id={`${panelId}-cue-hint`} className="text-xs text-muted-foreground">Short reminders the room reads from the screen, for example: Pack the shoulder.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="General load guidance (optional)" value={step.load} onChange={load => onChange({ load })} maxLength={LIMITS.load} hint="A range for the group, never one member's weight, for example: a bell you can press 8 times. Also fills rounds without a specific load." />
            <TextField label="Easier option (optional)" value={step.regression} onChange={regression => onChange({ regression })} maxLength={80} hint="For your reference and the member's own screen, for example: half-kneeling press." />
          </div>
          <TextField label="When to stop (optional)" value={step.stop} onChange={stop => onChange({ stop })} maxLength={80} suggested={mark('stop')} hint="For example: stop the set when speed or position changes." />

          <div className="flex flex-wrap gap-2 border-t pt-3">
            <Button type="button" variant="outline" size="sm" className="h-10" onClick={onDuplicate}><Copy className="mr-1.5 h-4 w-4" />Duplicate</Button>
            <Button type="button" variant="ghost" size="sm" className="h-10 text-destructive hover:text-destructive" onClick={onRemove}><Trash2 className="mr-1.5 h-4 w-4" />Remove</Button>
          </div>
        </div>
      )}
    </Reorder.Item>
  );
}
