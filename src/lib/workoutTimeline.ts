/**
 * Timer engine for the Studio Display and its phone remote.
 * The clock is always derived from elapsed time against a server-stamped anchor, never from a ticking counter,
 * so a throttled tab, a sleeping screen or a dropped connection cannot make the workout drift.
 */
import { complexLabel, doseLabel, parseLadder, roundDose, roundLoad, shortDuration, stepMatrix, stepParts, type ProgramContent, type ProgramStep } from './workoutProgram';

export type SegmentKind = 'prep' | 'work' | 'rest' | 'switch';
export interface RailItem {
  value: string;
  load: string | null;
  /** Multi-movement round lines shown inside each round column. */
  lines?: { reps: string; name: string }[];
}
/** Every rung of a ladder, or every interval of a progressive EMOM, so the whole plan can stay on screen. */
export interface Rail {
  name: 'Rung' | 'Round' | 'Minute' | 'Interval';
  /** What the numbers count: "reps", "per side", "swings". */
  unit: string;
  items: RailItem[];
}
export interface Segment {
  stepId: string;
  blockIndex: number;
  stepIndex: number;
  blockTitle: string;
  kind: SegmentKind;
  /** Movement name; prep, rest and switch segments keep the movement they belong to. */
  title: string;
  dose: string;
  summaryDose: string;
  load: string | null;
  cues: string[];
  stop: string | null;
  side: 'Left' | 'Right' | null;
  round: { current: number; total: number; unit: 'Round' | 'Minute' | 'Interval' | 'Rung' } | null;
  /** For ladders: which complete trip through the rungs this is. */
  cycle: { current: number; total: number } | null;
  /** null = open stopwatch that waits for the coach. */
  durationMs: number | null;
  /** Complex: the movements done back to back, in order. Empty for a single movement. */
  parts: string[];
  /** The step's full progression; `round.current` marks the room's place unless the step is self-paced. */
  rail: Rail | null;
  /** One clock for the whole step: athletes work through the rail at their own pace. */
  selfPaced: boolean;
}

export type DisplayStatus = 'ready' | 'running' | 'paused' | 'ended';
export interface ClockState {
  status: DisplayStatus;
  index: number;
  elapsedMs: number;
  /** Server time (ms) when the current segment's clock last started or resumed. */
  anchorAt: number | null;
}
export interface Position {
  index: number;
  elapsedMs: number;
  /** Time left in a timed segment; null on an open stopwatch. */
  remainingMs: number | null;
  /** 0–1 through a timed segment; null on an open stopwatch. */
  progress: number | null;
  complete: boolean;
  segment: Segment | null;
  next: Segment | null;
}

const seconds = (value: number | null | undefined) => Math.max(0, value ?? 0) * 1000;

/** A longer EMOM would not be readable from the back of the room. */
const RAIL_MAX = 12;

function stepRail(step: ProgramStep): Rail | null {
  // A dose the coach rewrote for this class replaces the planned progression.
  if (step.doseOverride?.trim()) return null;
  const load = (index: number) => step.loadSequence?.[index]?.trim() || null;
  if (step.mode === 'ladder') {
    const matrix = stepMatrix(step);
    if (matrix) {
      const roundCount = matrix[0]?.reps.length ?? 0;
      if (roundCount < 1) return null;
      return {
        name: 'Round',
        unit: step.sides === 'each' ? 'per side' : '',
        items: Array.from({ length: roundCount }, (_, index) => ({
          value: String(index + 1),
          load: load(index),
          lines: matrix.map(row => ({ reps: row.reps[index] ?? '', name: row.name })),
        })),
      };
    }
    const rungs = parseLadder(step.ladder);
    if (!rungs || rungs.length < 2) return null;
    return { name: 'Rung', unit: step.sides === 'each' ? 'per side' : 'reps', items: rungs.map((rung, index) => ({ value: String(rung), load: load(index) })) };
  }
  const progression = step.mode === 'emom' ? step.repProgression : null;
  const total = Math.max(1, step.rounds ?? 1);
  if (!progression || total < 2 || total > RAIL_MAX) return null;
  return {
    name: (step.workSeconds ?? 60) === 60 ? 'Minute' : 'Interval', unit: progression.unit.trim() || 'reps',
    items: Array.from({ length: total }, (_, index) => ({ value: String(progression.start + index * progression.step), load: load(index) })),
  };
}

export function buildTimeline(content: ProgramContent): Segment[] {
  const timeline: Segment[] = [];
  content.blocks.forEach((block, blockIndex) => block.steps.forEach((step, stepIndex) => {
    const base = {
      stepId: step.id, blockIndex, stepIndex, blockTitle: block.title, title: step.name, dose: doseLabel(step),
      summaryDose: [complexLabel(step), doseLabel(step)].filter(Boolean).join(' · '),
      load: step.load?.trim() || null, cues: step.cues.filter(Boolean).slice(0, 4), stop: step.stop?.trim() || null,
      parts: stepParts(step), rail: stepRail(step), selfPaced: false,
    };
    const push = (kind: SegmentKind, durationMs: number | null, extra: Partial<Pick<Segment, 'side' | 'round' | 'cycle' | 'dose' | 'load' | 'selfPaced'>> = {}) =>
      timeline.push({ ...base, kind, durationMs, side: null, round: null, cycle: null, ...extra });

    if (seconds(step.prepSeconds) > 0) push('prep', seconds(step.prepSeconds));
    if (step.mode === 'emom') {
      const total = Math.max(1, step.rounds ?? 1);
      const every = Math.max(1, step.workSeconds ?? 60);
      for (let current = 1; current <= total; current++) push('work', every * 1000, {
        dose: roundDose(step, current), load: roundLoad(step, current),
        round: { current, total, unit: every === 60 ? 'Minute' : 'Interval' },
      });
    } else if (step.mode === 'ladder' && !step.capSeconds) {
      const matrix = stepMatrix(step);
      const roundCount = matrix ? Math.max(1, matrix[0]?.reps.length ?? 1) : (parseLadder(step.ladder)?.length ?? 1);
      const totalSets = Math.max(1, step.sets ?? 1);
      const duration = null;
      for (let set = 1; set <= totalSets; set++) {
        for (let rung = 1; rung <= roundCount; rung++) {
          const round = { current: rung, total: roundCount, unit: matrix ? 'Round' as const : 'Rung' as const };
          const cycle = { current: set, total: totalSets };
          const target = { dose: roundDose(step, rung), load: roundLoad(step, rung), round, cycle };
          if (step.sides === 'each') {
            push('work', duration, { ...target, side: 'Left' });
            if (seconds(step.switchSeconds) > 0) push('switch', seconds(step.switchSeconds), { round, cycle });
            push('work', duration, { ...target, side: 'Right' });
          } else push('work', duration, target);
        }
        if (set < totalSets && seconds(step.restSeconds) > 0) push('rest', seconds(step.restSeconds), { cycle: { current: set, total: totalSets } });
      }
    } else if (step.mode === 'ladder') {
      // A time cap makes the ladder self-paced: one countdown, every rung on screen, nobody waits for the room.
      const sets = Math.max(1, step.sets ?? 1);
      const between = sets > 1 && seconds(step.restSeconds) > 0 ? ` · rest ${shortDuration(step.restSeconds ?? 0)} between` : '';
      push('work', seconds(step.capSeconds), { selfPaced: true, ...(base.rail ? { dose: sets > 1 ? `${sets} times through${between}` : '' } : {}) });
    } else if (step.mode === 'time') {
      const total = Math.max(1, step.rounds ?? 1);
      const work = Math.max(1, step.workSeconds ?? 1) * 1000;
      for (let current = 1; current <= total; current++) {
        const round = total > 1 ? { current, total, unit: 'Round' as const } : null;
        if (step.sides === 'each') {
          push('work', work, { side: 'Left', round });
          if (seconds(step.switchSeconds) > 0) push('switch', seconds(step.switchSeconds), { round });
          push('work', work, { side: 'Right', round });
        } else push('work', work, { round });
        if (current < total && seconds(step.restSeconds) > 0) push('rest', seconds(step.restSeconds), { round });
      }
    } else {
      push('work', seconds(step.capSeconds) > 0 ? seconds(step.capSeconds) : null);
    }
  }));
  return timeline;
}

/** Rough length of an untimed step, so the builder can show an honest "about 45 min". */
function openStepSeconds(step: ProgramStep): number {
  if (step.capSeconds) return step.capSeconds;
  const sides = step.sides === 'each' ? 2 : 1;
  const sets = Math.max(1, step.sets ?? 1);
  const rest = step.restSeconds ?? 0;
  if (step.mode === 'sets') return sets * 30 * sides + Math.max(0, sets - 1) * rest;
  if (step.mode === 'ladder') {
    const reps = (parseLadder(step.ladder) ?? [1]).reduce((sum, rung) => sum + rung, 0);
    // Rest between complete ladders is already a timed timeline segment.
    return sets * reps * 5 * sides;
  }
  return 120;
}

export function estimateSeconds(content: ProgramContent): number {
  const timed = buildTimeline(content).reduce((sum, segment) => sum + (segment.durationMs ?? 0), 0) / 1000;
  const open = content.blocks.flatMap(block => block.steps).filter(step => step.mode !== 'emom' && step.mode !== 'time' && !step.capSeconds)
    .reduce((sum, step) => sum + openStepSeconds(step), 0);
  return Math.round(timed + open);
}

/** Where the workout is right now. Timed segments roll forward by themselves; open ones wait for the coach. */
export function resolvePosition(timeline: Segment[], clock: ClockState, nowMs: number): Position {
  let index = Math.min(Math.max(0, clock.index), timeline.length);
  let elapsedMs = Math.max(0, clock.elapsedMs);
  const running = clock.status === 'running' && clock.anchorAt != null;
  if (running && clock.anchorAt != null) elapsedMs += Math.max(0, nowMs - clock.anchorAt);
  while (index < timeline.length) {
    const duration = timeline[index].durationMs;
    if (duration == null || elapsedMs < duration) break;
    if (!running) { elapsedMs = duration; break; }
    elapsedMs -= duration;
    index += 1;
  }
  const segment = timeline[index] ?? null;
  if (!segment) return { index: timeline.length, elapsedMs: 0, remainingMs: null, progress: null, complete: true, segment: null, next: null };
  const duration = segment.durationMs;
  return {
    index, elapsedMs,
    remainingMs: duration == null ? null : Math.max(0, duration - elapsedMs),
    progress: duration == null ? null : Math.min(1, elapsedMs / duration),
    complete: false, segment, next: timeline[index + 1] ?? null,
  };
}

export type Intent = 'toggle' | 'next' | 'previous' | 'repeat' | 'skip' | 'end' | { goto: number };
export interface PlannedCommand { command: 'start' | 'pause' | 'seek' | 'end'; index: number; elapsedMs: number }

/** Turns a button or key press into the command sent to the server, based on the position this device sees. */
export function planCommand(timeline: Segment[], clock: ClockState, nowMs: number, intent: Intent): PlannedCommand | null {
  if (clock.status === 'ended') return null;
  const position = resolvePosition(timeline, clock, nowMs);
  const here = position.index;
  const last = timeline.length;
  if (typeof intent === 'object') return { command: 'seek', index: Math.min(Math.max(0, intent.goto), last), elapsedMs: 0 };
  switch (intent) {
    case 'toggle':
      if (clock.status === 'running') return { command: 'pause', index: here, elapsedMs: Math.round(position.elapsedMs) };
      // Starting again after the last step restarts the session from the top.
      return { command: 'start', index: position.complete ? 0 : here, elapsedMs: position.complete ? 0 : Math.round(position.elapsedMs) };
    case 'next':
      return { command: 'seek', index: Math.min(here + 1, last), elapsedMs: 0 };
    case 'previous':
      return { command: 'seek', index: position.complete || position.elapsedMs <= 3000 ? Math.max(0, here - 1) : here, elapsedMs: 0 };
    case 'repeat': {
      let first = Math.min(here, last - 1);
      while (first > 0 && timeline[first - 1].stepId === timeline[first].stepId) first -= 1;
      return { command: 'seek', index: Math.max(0, first), elapsedMs: 0 };
    }
    case 'skip': {
      let after = here;
      while (after < last && timeline[after].stepId === timeline[here]?.stepId) after += 1;
      return { command: 'seek', index: Math.min(after, last), elapsedMs: 0 };
    }
    case 'end':
      return { command: 'end', index: here, elapsedMs: Math.round(position.elapsedMs) };
  }
}

/** mm:ss (or h:mm:ss). Countdowns round up so the clock reads 0:01 until the segment truly ends. */
export function formatClock(ms: number, countdown = false): string {
  const total = Math.max(0, countdown ? Math.ceil(ms / 1000) : Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = String(total % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${secs}` : `${String(minutes).padStart(2, '0')}:${secs}`;
}

export const SEGMENT_HEADLINE: Record<SegmentKind, string> = { prep: 'Get ready', work: '', rest: 'Rest', switch: 'Switch sides' };

/** What the screen says is coming, e.g. "Rest · 00:30" or "Goblet squat · 3 × 5". */
export function nextLabel(next: Segment | null): string {
  if (!next) return 'Finish';
  if (next.kind === 'rest') return `Rest · ${formatClock(next.durationMs ?? 0)}`;
  if (next.kind === 'switch') return 'Switch sides';
  if (next.kind === 'prep') return `Get ready · ${next.title}`;
  const detail = [
    next.side ? `${next.side} side` : null,
    next.round ? `${next.round.unit} ${next.round.current} of ${next.round.total}` : null,
    next.selfPaced ? next.summaryDose : next.dose,
    next.load,
    next.selfPaced && next.durationMs != null ? `self-paced ${formatClock(next.durationMs)}` : null,
  ].filter(Boolean).join(' · ');
  return detail ? `${next.title} · ${detail}` : next.title;
}

export interface OutlineStep { stepId: string; blockIndex: number; blockTitle: string; title: string; dose: string; firstIndex: number; lastIndex: number; seconds: number | null }

/** Segments grouped by step for the session outline in the builder and on the remote. */
export function stepOutline(timeline: Segment[]): OutlineStep[] {
  const steps: OutlineStep[] = [];
  timeline.forEach((segment, index) => {
    const current = steps[steps.length - 1];
    if (current && current.stepId === segment.stepId) {
      current.lastIndex = index;
      current.seconds = current.seconds == null || segment.durationMs == null ? null : current.seconds + segment.durationMs / 1000;
    } else {
      steps.push({ stepId: segment.stepId, blockIndex: segment.blockIndex, blockTitle: segment.blockTitle, title: segment.title, dose: segment.summaryDose,
        firstIndex: index, lastIndex: index, seconds: segment.durationMs == null ? null : segment.durationMs / 1000 });
    }
  });
  return steps;
}
