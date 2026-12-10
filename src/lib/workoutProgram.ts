/**
 * Workout programming model shared by the coach builder, the member workout screen and the Studio Display.
 * A workout is ordered blocks of steps. The publish rules here are mirrored by `assert_workout_content` in the database.
 */
export type StepMode = 'sets' | 'ladder' | 'emom' | 'time' | 'open';
export type BlockKind = 'primer' | 'strength' | 'capacity' | 'reset' | 'custom';
export type MovementFamily = 'breathing' | 'rolling_rocking' | 'crawling' | 'ballistics' | 'grinds' | 'carries' | 'other';
export type Visibility = 'private' | 'shared' | 'official';
export type TemplateStatus = 'draft' | 'published' | 'archived';

export interface RepProgression {
  /** Reps in the first EMOM interval. */
  start: number;
  /** Reps added each interval; negative values descend. */
  step: number;
  /** Short label after the number, such as "reps" or "swings". */
  unit: string;
}

export interface RoundMatrixRow {
  /** Movement name, e.g. "Swings", "Squats", "Clean & Press". */
  name: string;
  /** Rep target for each round in order, e.g. ["10", "9", "10"]. */
  reps: string[];
}

export interface ProgramStep {
  id: string;
  exerciseId: string | null;
  name: string;
  mode: StepMode;
  /** sets and ladder: how many times through. */
  sets?: number | null;
  /** sets: reps per set ("5", "8-10"); emom: work each interval ("10 swings"); open: free wording. */
  reps?: string | null;
  /** ladder rungs, e.g. "1, 2, 3" or a pyramid such as "2, 4, 6, 4, 2". */
  ladder?: string | null;
  /** ladder: multi-movement rounds where each movement has its own rep target per round. */
  roundMatrix?: RoundMatrixRow[] | null;
  /** emom: optional arithmetic rep progression instead of the same reps every interval. */
  repProgression?: RepProgression | null;
  /** ladder and emom: optional load for each rung/interval; missing entries use `load`. */
  loadSequence?: string[] | null;
  /** Complex: movements done back to back as one unit, in order, e.g. ["2 cleans", "1 press", "3 front squats"]. */
  parts?: string[] | null;
  sides?: 'none' | 'each';
  /** time: rounds; emom: number of intervals. */
  rounds?: number | null;
  /** time: work per round; emom: length of one interval (60 = every minute). */
  workSeconds?: number | null;
  restSeconds?: number | null;
  prepSeconds?: number | null;
  switchSeconds?: number | null;
  /** sets, ladder and open: optional time cap that turns the stopwatch into a countdown. On a ladder it also makes the work self-paced. */
  capSeconds?: number | null;
  load?: string | null;
  cues: string[];
  regression?: string | null;
  stop?: string | null;
  videoId?: string | null;
  /** Live wording set from the remote for one display session. */
  doseOverride?: string | null;
}
export interface ProgramBlock { id: string; kind: BlockKind; title: string; steps: ProgramStep[] }
export interface ProgramContent { blocks: ProgramBlock[] }

export interface Movement {
  id: string;
  name: string;
  family: MovementFamily;
  cues: string[];
  regression: string | null;
  progression: string | null;
  is_unilateral: boolean;
  equipment: string[];
  contraindications: string | null;
  video_id: string | null;
}

export const FAMILY_LABELS: Record<MovementFamily, string> = {
  breathing: 'Breathing & head control',
  rolling_rocking: 'Rolling & rocking',
  crawling: 'Crawling & cross-patterning',
  ballistics: 'Kettlebell ballistics',
  grinds: 'Grinds & stability',
  carries: 'Carries & recovery',
  other: 'Other',
};
export const FAMILY_ORDER = Object.keys(FAMILY_LABELS) as MovementFamily[];

export const MODE_LABELS: Record<StepMode, { label: string; hint: string }> = {
  sets: { label: 'Sets × reps', hint: 'Stopwatch counts up; you move on when the group is done.' },
  ladder: { label: 'Ladder / pyramid', hint: 'Coach-led rung by rung, or self-paced on one countdown when you add a time cap.' },
  emom: { label: 'EMOM', hint: 'Work at the top of every interval; the screen advances by itself.' },
  time: { label: 'Timed / intervals', hint: 'Work and rest countdowns for one or more rounds.' },
  open: { label: 'Open stopwatch', hint: 'No dose required. Add a time cap to count down instead.' },
};
export const MODE_ORDER = Object.keys(MODE_LABELS) as StepMode[];

export const BLOCK_PRESETS: { kind: BlockKind; title: string; hint: string }[] = [
  { kind: 'primer', title: 'Reset & Primer', hint: 'Breathing, head control, rolling, rocking, crawling. 5–8 minutes.' },
  { kind: 'strength', title: 'Skill & Strength', hint: 'Ladders, sets and one-side-at-a-time work with full rest.' },
  { kind: 'capacity', title: 'Ballistics & Capacity', hint: 'EMOM, intervals or density practice.' },
  { kind: 'reset', title: 'Down-Regulation', hint: 'Breathing, easy walking and a gentle reset.' },
];

export const VISIBILITY_LABELS: Record<Visibility, { label: string; hint: string }> = {
  private: { label: 'Private', hint: 'Only you and admins can see it.' },
  shared: { label: 'Studio shared', hint: 'Every coach can present and copy the published version.' },
  official: { label: 'Official', hint: 'The Drake standard. Only admins can edit it.' },
};

export const LIMITS = {
  blocks: 12, stepsPerBlock: 30, cues: 4, name: 80, blockTitle: 60, cue: 80,
  sets: [1, 50], rounds: [1, 100], workSeconds: [0, 3600], restSeconds: [0, 3600],
  prepSeconds: [0, 120], switchSeconds: [0, 120], capSeconds: [0, 7200],
  progressionStart: [1, 99], progressionStep: [-50, 50], progressionUnit: 24,
  loadSequence: 100, load: 60, parts: 6, part: 40,
  matrixRows: 6, matrixRounds: 10, matrixName: 40, matrixRep: 12,
} as const;
const NUMERIC_FIELDS = ['sets', 'rounds', 'workSeconds', 'restSeconds', 'prepSeconds', 'switchSeconds', 'capSeconds'] as const;
const FIELD_LABELS: Record<(typeof NUMERIC_FIELDS)[number], string> = {
  sets: 'Sets', rounds: 'Rounds', workSeconds: 'Work time', restSeconds: 'Rest', prepSeconds: 'Get-ready countdown',
  switchSeconds: 'Side switch', capSeconds: 'Time cap',
};

export const newId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`).slice(0, 13);

/** The studio's everyday Movement Prep block, inserted with one tap and edited like any other block. */
export const STUDIO_WARMUP = ['Quads-Elevated Pigeon', 'OS Resets', 'Stall Bar', 'Stick Shoulder A', 'Chi Flow'];
export function studioWarmupBlock(): ProgramBlock {
  return { id: newId(), kind: 'primer', title: 'Movement Prep & Warm-Up', steps: STUDIO_WARMUP.map(name => ({ ...stepFromMovement(null, name), sets: 1, reps: '5', restSeconds: 0 })) };
}

export function defaultSkeleton(): ProgramContent {
  return { blocks: BLOCK_PRESETS.map(preset => ({ id: newId(), kind: preset.kind, title: preset.title, steps: [] })) };
}

/** Sensible starting dose for a movement, by family. Coaches adjust it per step. */
export function stepFromMovement(movement: Movement | null, name = ''): ProgramStep {
  const base: ProgramStep = {
    id: newId(), exerciseId: movement?.id ?? null, name: movement?.name ?? name, mode: 'sets', sets: 3, reps: '5',
    sides: movement?.is_unilateral ? 'each' : 'none', restSeconds: 60, cues: (movement?.cues ?? []).slice(0, 3),
    regression: movement?.regression ?? null, videoId: movement?.video_id ?? null,
  };
  switch (movement?.family) {
    case 'breathing': return { ...base, mode: 'time', rounds: 1, workSeconds: 120, restSeconds: 0, sets: null, reps: null };
    case 'rolling_rocking': return { ...base, mode: 'sets', sets: 2, reps: '5', restSeconds: 0 };
    case 'crawling': return { ...base, mode: 'time', rounds: 3, workSeconds: 40, restSeconds: 20, sides: 'none', sets: null, reps: null };
    case 'ballistics': return { ...base, mode: 'emom', rounds: 10, workSeconds: 60, reps: '10 reps', prepSeconds: 10, restSeconds: 0, sets: null, stop: 'Stop the set when speed or position changes.' };
    case 'carries': return { ...base, mode: 'time', rounds: 3, workSeconds: 45, restSeconds: 45, switchSeconds: 10, sets: null, reps: null };
    default: return base;
  }
}

/** Dose fields the app can fill in for the coach. The builder marks them "Suggested" until they are changed. */
export const STARTER_FIELDS = ['sets', 'reps', 'rounds', 'workSeconds', 'restSeconds', 'prepSeconds', 'switchSeconds', 'stop'] as const;
export type StarterField = (typeof STARTER_FIELDS)[number] | 'repProgression';

/** The starting values a new step came with, so the builder can mark them. */
export const starterFields = (step: ProgramStep): StarterField[] => STARTER_FIELDS.filter(field => step[field] != null && step[field] !== '');

const MODE_STARTERS: Record<StepMode, Partial<Pick<ProgramStep, (typeof STARTER_FIELDS)[number]>>> = {
  sets: { sets: 3, reps: '5', restSeconds: 60 },
  ladder: { sets: 3, restSeconds: 60 },
  emom: { reps: '10 reps', rounds: 10, prepSeconds: 10 },
  time: { workSeconds: 30, restSeconds: 30, rounds: 4 },
  open: {},
};

/**
 * What a timer type needs when the coach switches to it. Anything already entered is kept, and `suggested` lists the
 * fields the app filled in. Rungs and round tables are never invented: the coach types them or taps an example.
 */
export function modeDefaults(step: ProgramStep, mode: StepMode): { patch: Partial<ProgramStep>; suggested: StarterField[] } {
  const patch: Partial<ProgramStep> = { mode };
  const suggested: StarterField[] = [];
  for (const field of STARTER_FIELDS) {
    const starter = MODE_STARTERS[mode][field];
    const current = step[field];
    if (starter === undefined || !(current == null || current === '' || (field === 'workSeconds' && current === 0))) continue;
    Object.assign(patch, { [field]: starter });
    suggested.push(field);
  }
  // An EMOM interval is a minute unless the coach says otherwise; a work time from another timer type does not carry over.
  if (mode === 'emom' && step.workSeconds !== 60) { patch.workSeconds = 60; suggested.push('workSeconds'); }
  return { patch, suggested };
}

/** A round table starts from the coach's own complex movements, or blank rows; sample movements are never saved as real ones. */
export function blankMatrix(parts?: string[] | null): RoundMatrixRow[] {
  const names = (parts ?? []).map(part => part.trim().slice(0, LIMITS.matrixName)).filter(Boolean).slice(0, LIMITS.matrixRows);
  return (names.length > 0 ? names : ['', '']).map(name => ({ name, reps: [] }));
}

/** Loaded only when the coach asks for an example, and labelled as one until it is edited. */
export const MATRIX_EXAMPLE: RoundMatrixRow[] = [
  { name: 'Swings', reps: ['10', '9', '10'] },
  { name: 'Squats', reps: ['2', '1', '2'] },
  { name: 'Clean & Press', reps: ['3', '2', '3'] },
];

export function parseLadder(text: string | null | undefined): number[] | null {
  if (!text || !/^\s*\d{1,2}(\s*,\s*\d{1,2}){0,9}\s*$/.test(text)) return null;
  const rungs = text.split(',').map(part => Number(part.trim()));
  return rungs.every(rung => rung >= 1) ? rungs : null;
}

/** Normalized multi-movement round matrix rows, or null when not set. */
export function stepMatrix(step: Pick<ProgramStep, 'roundMatrix'>): RoundMatrixRow[] | null {
  const rows = step.roundMatrix;
  if (!rows || rows.length === 0) return null;
  const cleaned = rows.map(row => ({
    name: row.name.trim(),
    reps: row.reps.map(rep => rep.trim()).filter(Boolean),
  })).filter(row => row.name && row.reps.length > 0);
  return cleaned.length > 0 ? cleaned : null;
}

/** The movements of a complex, in order; empty for a single movement. */
export const stepParts = (step: Pick<ProgramStep, 'parts'>): string[] => (step.parts ?? []).map(part => part.trim()).filter(Boolean);
/** A complex the way a coach writes it: "2 cleans + 1 press + 3 front squats". */
export const complexLabel = (step: Pick<ProgramStep, 'parts'>): string => stepParts(step).join(' + ');

/** 45 → "45s", 60 → "1 min", 90 → "1:30". */
export function shortDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total}s`;
  if (total % 60 === 0) return `${total / 60} min`;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

const sideSuffix = (step: ProgramStep) => (step.sides === 'each' ? ' each side' : '');

/** The exact target for one rung or interval, so athletes never calculate the progression on the floor. */
export function roundDose(step: ProgramStep, current: number): string {
  if (step.doseOverride?.trim()) return step.doseOverride.trim();
  if (step.mode === 'emom') {
    const progression = step.repProgression;
    if (!progression) return step.reps?.trim() ?? '';
    const reps = progression.start + (Math.max(1, current) - 1) * progression.step;
    return `${reps} ${progression.unit.trim() || 'reps'}`;
  }
  if (step.mode === 'ladder') {
    const matrix = stepMatrix(step);
    if (matrix) {
      const index = Math.max(1, current) - 1;
      return matrix.map(row => `${row.reps[index] ?? ''} ${row.name}`.trim()).filter(Boolean).join(' · ');
    }
    const rungs = parseLadder(step.ladder);
    const rung = rungs?.[Math.max(1, current) - 1];
    return rung == null ? '' : `${rung} ${rung === 1 ? 'rep' : 'reps'}`;
  }
  return doseLabel(step);
}

/** A per-round load wins; otherwise the general group guidance remains the fallback. */
export function roundLoad(step: ProgramStep, current: number): string | null {
  return step.loadSequence?.[Math.max(1, current) - 1]?.trim() || step.load?.trim() || null;
}

/** Compact load wording for the collapsed builder row and member workout summary. */
export function loadLabel(step: ProgramStep): string | null {
  const sequence = step.loadSequence?.map(load => load.trim()).filter(Boolean).join(' → ');
  return sequence || step.load?.trim() || null;
}

/** The dose a coach intends, in StrongFirst-friendly notation: "(1, 2, 3) × 3", "5L / 5R", "10 reps · EMOM 10 min". */
export function doseLabel(step: ProgramStep): string {
  if (step.doseOverride?.trim()) return step.doseOverride.trim();
  const reps = step.reps?.trim() ?? '';
  switch (step.mode) {
    case 'sets': {
      const perSet = step.sides === 'each' && /^\d+$/.test(reps) ? `${reps}L / ${reps}R` : `${reps}${reps ? sideSuffix(step) : ''}`;
      const sets = step.sets ?? 1;
      return sets > 1 ? (perSet ? `${sets} × ${perSet}` : `${sets} ${stepParts(step).length > 0 ? 'rounds' : 'sets'}`) : perSet;
    }
    case 'ladder': {
      const matrix = stepMatrix(step);
      if (matrix) {
        const roundCount = matrix[0]?.reps.length ?? 0;
        const sets = step.sets ?? 1;
        const base = `${roundCount} ${roundCount === 1 ? 'round' : 'rounds'} · ${matrix.length} ${matrix.length === 1 ? 'movement' : 'movements'}`;
        return `${base}${sets > 1 ? ` × ${sets}` : ''}${sideSuffix(step)}`;
      }
      const rungs = parseLadder(step.ladder);
      const ladder = rungs ? `(${rungs.join(', ')})` : '(ladder)';
      return `${ladder} × ${step.sets ?? 1}${sideSuffix(step)}`;
    }
    case 'emom': {
      const every = step.workSeconds ?? 60;
      const rounds = step.rounds ?? 1;
      const progression = step.repProgression;
      const progressionText = progression
        ? `${progression.start} ${progression.unit.trim() || 'reps'}, ${progression.step > 0 ? '+' : '−'}${Math.abs(progression.step)} each ${every === 60 ? 'minute' : 'interval'}`
        : reps;
      const lead = progressionText ? `${progressionText} · ` : '';
      return every === 60 ? `${lead}EMOM ${rounds} min` : `${lead}every ${shortDuration(every)} × ${rounds}`;
    }
    case 'time': {
      const work = shortDuration(step.workSeconds ?? 0);
      const rounds = step.rounds ?? 1;
      if (rounds <= 1) return `${work}${sideSuffix(step)}`;
      const rest = step.restSeconds ? ` / ${shortDuration(step.restSeconds)} rest` : '';
      return `${work} work${rest} × ${rounds}${sideSuffix(step)}`;
    }
    default:
      return reps;
  }
}

export interface ProgramIssue { blockId?: string; stepId?: string; message: string }

/** Rules a workout must meet before it can be published or presented. A private draft may break them. */
export function validateProgram(content: ProgramContent): ProgramIssue[] {
  const issues: ProgramIssue[] = [];
  if (!content.blocks.some(block => block.steps.length > 0)) return [{ message: 'Add at least one movement before publishing.' }];
  if (content.blocks.length > LIMITS.blocks) issues.push({ message: `A workout can have at most ${LIMITS.blocks} blocks.` });
  for (const block of content.blocks) {
    const title = block.title.trim();
    if (!title || title.length > LIMITS.blockTitle) issues.push({ blockId: block.id, message: `Every block needs a title of up to ${LIMITS.blockTitle} characters.` });
    // Empty blocks are left out when publishing (publish_workout_template), so they never block a coach.
    if (block.steps.length === 0) continue;
    if (block.steps.length > LIMITS.stepsPerBlock) issues.push({ blockId: block.id, message: `"${title}" has more than ${LIMITS.stepsPerBlock} movements.` });
    for (const step of block.steps) {
      const name = step.name.trim();
      const flag = (message: string) => issues.push({ blockId: block.id, stepId: step.id, message: `${name || 'Unnamed movement'}: ${message}` });
      if (!name) flag('choose or type a movement.');
      else if (name.length > LIMITS.name) flag(`the name is longer than ${LIMITS.name} characters.`);
      for (const field of NUMERIC_FIELDS) {
        const value = step[field];
        if (value == null) continue;
        const [low, high] = LIMITS[field];
        if (!Number.isFinite(value) || !Number.isInteger(value) || value < low || value > high) flag(`${FIELD_LABELS[field]} must be a whole number from ${low} to ${high}.`);
      }
      if ((step.mode === 'time' || step.mode === 'emom') && !((step.workSeconds ?? 0) >= 1)) flag('set a work time of at least 1 second.');
      const rawMatrix = step.roundMatrix;
      const hasMatrix = Array.isArray(rawMatrix) && rawMatrix.length > 0;
      if (hasMatrix) {
        if (rawMatrix.length > LIMITS.matrixRows) flag(`a round matrix lists at most ${LIMITS.matrixRows} movements.`);
        const expectedRounds = rawMatrix[0]?.reps.length ?? 0;
        let matrixInvalid = false;
        for (const row of rawMatrix) {
          const rowName = row.name.trim();
          if (!rowName || rowName.length > LIMITS.matrixName) {
            flag(`each movement in a round matrix is 1 to ${LIMITS.matrixName} characters.`);
            matrixInvalid = true;
            break;
          }
          if (row.reps.length < 1 || row.reps.length > LIMITS.matrixRounds) {
            flag(`a round matrix has 1 to ${LIMITS.matrixRounds} rounds.`);
            matrixInvalid = true;
            break;
          }
          if (row.reps.length !== expectedRounds) {
            flag('every movement in the round matrix needs the same number of rounds.');
            matrixInvalid = true;
            break;
          }
          if (row.reps.some(rep => !rep.trim() || rep.length > LIMITS.matrixRep)) {
            flag(`each round rep target is 1 to ${LIMITS.matrixRep} characters.`);
            matrixInvalid = true;
            break;
          }
        }
        void matrixInvalid;
      } else if (step.mode === 'ladder' && !parseLadder(step.ladder)) {
        flag('enter ladder rungs such as 1, 2, 3.');
      }
      const progression = step.repProgression;
      if (step.mode === 'emom' && progression) {
        if (!Number.isInteger(progression.start) || progression.start < LIMITS.progressionStart[0] || progression.start > LIMITS.progressionStart[1]) flag('starting reps must be a whole number from 1 to 99.');
        if (!Number.isInteger(progression.step) || progression.step === 0 || progression.step < LIMITS.progressionStep[0] || progression.step > LIMITS.progressionStep[1]) flag('rep change must be a non-zero whole number from -50 to 50.');
        if (!progression.unit.trim() || progression.unit.length > LIMITS.progressionUnit) flag(`the reps label must be 1 to ${LIMITS.progressionUnit} characters.`);
        const rounds = Math.max(1, step.rounds ?? 1);
        const first = progression.start;
        const last = progression.start + (rounds - 1) * progression.step;
        if (Math.min(first, last) < 1 || Math.max(first, last) > 99) flag(`the progression must stay between 1 and 99 reps across all ${rounds} intervals.`);
      }
      if (step.loadSequence && (step.loadSequence.length > LIMITS.loadSequence || step.loadSequence.some(load => load.length > LIMITS.load))) flag(`use at most ${LIMITS.loadSequence} round loads of ${LIMITS.load} characters each.`);
      if ((step.load?.length ?? 0) > LIMITS.load) flag(`load guidance is up to ${LIMITS.load} characters.`);
      if (step.parts && (step.parts.length > LIMITS.parts || step.parts.some(part => !part.trim() || part.length > LIMITS.part))) flag(`a complex lists up to ${LIMITS.parts} movements of 1 to ${LIMITS.part} characters each.`);
      if (step.cues.length > LIMITS.cues) flag(`show at most ${LIMITS.cues} cues.`);
      if (step.cues.some(cue => cue.length > LIMITS.cue)) flag(`each cue is up to ${LIMITS.cue} characters.`);
    }
  }
  return issues;
}

export const countSteps = (content: ProgramContent) => content.blocks.reduce((total, block) => total + block.steps.length, 0);

const text = (value: unknown) => (typeof value === 'string' ? value : null);
const whole = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null);

/** Reads workout content from the database defensively, so a malformed row cannot crash a screen. */
export function parseProgram(raw: unknown): ProgramContent {
  const blocks = Array.isArray((raw as { blocks?: unknown })?.blocks) ? (raw as { blocks: unknown[] }).blocks : [];
  return {
    blocks: blocks.filter((block): block is Record<string, unknown> => Boolean(block) && typeof block === 'object').map(block => ({
      id: text(block.id) ?? newId(),
      kind: (['primer', 'strength', 'capacity', 'reset', 'custom'] as const).find(kind => kind === block.kind) ?? 'custom',
      title: text(block.title) ?? '',
      steps: (Array.isArray(block.steps) ? block.steps : []).filter((step): step is Record<string, unknown> => Boolean(step) && typeof step === 'object').map(step => ({
        id: text(step.id) ?? newId(),
        exerciseId: text(step.exerciseId),
        name: text(step.name) ?? '',
        mode: MODE_ORDER.find(mode => mode === step.mode) ?? 'sets',
        sets: whole(step.sets), reps: text(step.reps), ladder: text(step.ladder),
        roundMatrix: Array.isArray(step.roundMatrix)
          ? step.roundMatrix
            .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === 'object')
            .slice(0, LIMITS.matrixRows)
            .map(row => ({
              name: text(row.name) ?? '',
              reps: Array.isArray(row.reps)
                ? row.reps.filter((rep): rep is string => typeof rep === 'string').slice(0, LIMITS.matrixRounds)
                : [],
            }))
          : null,
        repProgression: step.repProgression && typeof step.repProgression === 'object' ? {
          start: whole((step.repProgression as Record<string, unknown>).start) ?? 0,
          step: whole((step.repProgression as Record<string, unknown>).step) ?? 0,
          unit: text((step.repProgression as Record<string, unknown>).unit) ?? '',
        } : null,
        loadSequence: Array.isArray(step.loadSequence) ? step.loadSequence.filter((load): load is string => typeof load === 'string').slice(0, LIMITS.loadSequence) : null,
        parts: Array.isArray(step.parts) ? step.parts.filter((part): part is string => typeof part === 'string').slice(0, LIMITS.parts) : null,
        sides: step.sides === 'each' ? 'each' : 'none',
        rounds: whole(step.rounds), workSeconds: whole(step.workSeconds), restSeconds: whole(step.restSeconds),
        prepSeconds: whole(step.prepSeconds), switchSeconds: whole(step.switchSeconds), capSeconds: whole(step.capSeconds),
        load: text(step.load),
        cues: Array.isArray(step.cues) ? step.cues.filter((cue): cue is string => typeof cue === 'string') : [],
        regression: text(step.regression), stop: text(step.stop), videoId: text(step.videoId), doseOverride: text(step.doseOverride),
      })),
    })),
  };
}

export interface MemberWorkoutItem {
  id: string; block: string; name: string; dose: string; sets: number; reps: string | null;
  durationSeconds: number | null; restSeconds: number | null; cues: string[]; regression: string | null; load: string | null; videoId: string | null;
}

/** The assigned version as a simple list for the member's follow-along screen. */
export function memberWorkoutItems(content: ProgramContent): MemberWorkoutItem[] {
  return content.blocks.flatMap(block => block.steps.map(step => {
    const timed = step.mode === 'time' || step.mode === 'emom';
    const matrix = stepMatrix(step);
    return {
      id: step.id, block: block.title, name: step.name, dose: [complexLabel(step), doseLabel(step)].filter(Boolean).join(' · '),
      sets: Math.max(1, (timed ? step.rounds : step.sets) ?? 1),
      reps: step.mode === 'ladder'
        ? (matrix ? matrix.map(row => `${row.name}: ${row.reps.join('/')}`).join(' · ') : (parseLadder(step.ladder)?.join(', ') ?? null))
        : (step.reps?.trim() || null),
      durationSeconds: timed ? (step.workSeconds ?? null) : null,
      restSeconds: step.mode === 'emom' ? null : (step.restSeconds || null),
      cues: step.cues, regression: step.regression?.trim() || null, load: loadLabel(step), videoId: step.videoId ?? null,
    };
  }));
}

const MOVEMENT_ALIASES: Record<string, string> = {
  'tgu': 'turkish get up',
  'get up': 'turkish get up',
  'get ups': 'turkish get up',
  'kb swing': 'kettlebell swing',
  'swing': 'kettlebell swing',
  'kb clean': 'kettlebell clean',
  'kb press': 'kettlebell press',
  'kb clean and press': 'kettlebell clean and press',
  'clean and press': 'kettlebell clean and press',
  'kb snatch': 'kettlebell snatch',
  'goblet squat': 'goblet squat',
  'front squat': 'front squat',
  'step up': 'step up',
  'step ups': 'step up',
};

/** Normalizes a movement name into a canonical lookup key for duplicate detection. */
export function canonicalMovementKey(raw: string): string {
  let cleaned = raw
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[-_/]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  cleaned = cleaned.replace(/^kb\b/, 'kettlebell');
  const words = cleaned.split(' ').map(word => {
    if (word.length > 3 && word.endsWith('es') && /(ch|sh|x|z|s)es$/.test(word)) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
    return word;
  });
  const normalized = words.join(' ');
  return MOVEMENT_ALIASES[normalized] ?? normalized;
}

export interface DedupeNotice {
  stepId: string;
  name: string;
  reason: 'merged' | 'skipped';
  existingLocation?: string;
}

export interface SkippedDraftStep {
  blockId: string;
  blockKind: BlockKind;
  blockTitle: string;
  step: ProgramStep;
  existingLocation: string;
}

export interface DedupeResult {
  program: ProgramContent;
  notices: DedupeNotice[];
  skippedSteps: SkippedDraftStep[];
}

/**
 * Tidies movement names against studio movements, merges duplicate rows/parts within a step,
 * and when adding to an existing workout, flags movements already present so the coach can
 * skip them by default or opt in to keeping them.
 */
export function dedupeMovements(
  draft: ProgramContent,
  options: { existing?: ProgramContent; studioNames?: string[]; mode?: 'replace' | 'add' } = {},
): DedupeResult {
  const { existing, studioNames = [], mode = 'replace' } = options;
  const studioMap = new Map<string, string>();
  for (const name of studioNames) {
    const key = canonicalMovementKey(name);
    if (key && !studioMap.has(key)) studioMap.set(key, name.trim());
  }
  const resolveName = (raw: string) => {
    const trimmed = raw.trim();
    const key = canonicalMovementKey(trimmed);
    return studioMap.get(key) ?? trimmed;
  };

  const existingKeys = new Map<string, string>();
  if (mode === 'add' && existing) {
    for (const block of existing.blocks) {
      for (const step of block.steps) {
        const key = canonicalMovementKey(step.name);
        if (key && !existingKeys.has(key)) existingKeys.set(key, `${block.title || 'Workout'} (${step.name})`);
        if (Array.isArray(step.roundMatrix)) {
          for (const row of step.roundMatrix) {
            const rowKey = canonicalMovementKey(row.name);
            if (rowKey && !existingKeys.has(rowKey)) existingKeys.set(rowKey, `${block.title || 'Workout'} (${row.name})`);
          }
        }
      }
    }
  }

  const notices: DedupeNotice[] = [];
  const skippedSteps: SkippedDraftStep[] = [];
  const blocks: ProgramBlock[] = [];

  for (const block of draft.blocks) {
    const seenInBlock = new Set<string>();
    const steps: ProgramStep[] = [];
    for (const rawStep of block.steps) {
      const step: ProgramStep = { ...rawStep, name: resolveName(rawStep.name) };
      if (Array.isArray(step.roundMatrix) && step.roundMatrix.length > 0) {
        const seenRows = new Set<string>();
        const mergedRows: RoundMatrixRow[] = [];
        for (const row of step.roundMatrix) {
          const rowKey = canonicalMovementKey(row.name);
          if (!rowKey) continue;
          if (seenRows.has(rowKey)) {
            notices.push({ stepId: step.id, name: resolveName(row.name), reason: 'merged' });
            continue;
          }
          seenRows.add(rowKey);
          mergedRows.push({ name: resolveName(row.name), reps: row.reps });
        }
        step.roundMatrix = mergedRows;
      }
      if (Array.isArray(step.parts) && step.parts.length > 0) {
        const seenParts = new Set<string>();
        step.parts = step.parts.filter(part => {
          const key = canonicalMovementKey(part);
          if (!key || seenParts.has(key)) return false;
          seenParts.add(key);
          return true;
        });
      }
      const stepKey = canonicalMovementKey(step.name);
      const isMatrix = Array.isArray(step.roundMatrix) && step.roundMatrix.length > 0;
      if (!isMatrix && stepKey && seenInBlock.has(stepKey)) {
        notices.push({ stepId: step.id, name: step.name, reason: 'merged' });
        continue;
      }
      if (!isMatrix && stepKey && mode === 'add' && existingKeys.has(stepKey)) {
        const existingLocation = existingKeys.get(stepKey)!;
        notices.push({ stepId: step.id, name: step.name, reason: 'skipped', existingLocation });
        skippedSteps.push({ blockId: block.id, blockKind: block.kind, blockTitle: block.title, step, existingLocation });
        continue;
      }
      if (stepKey) seenInBlock.add(stepKey);
      steps.push(step);
    }
    if (steps.length > 0) blocks.push({ ...block, steps });
  }

  return { program: { blocks }, notices, skippedSteps };
}
