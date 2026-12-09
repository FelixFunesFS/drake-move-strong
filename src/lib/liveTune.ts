import { LIMITS, type ProgramStep } from '@/lib/workoutProgram';
import type { Segment } from '@/lib/workoutTimeline';

export type TuneField = 'capSeconds' | 'rounds' | 'sets' | 'reps';
export interface TuneCount { field: TuneField; value: number; min: number; max: number; label: string }
export interface TuneOptions { cap: TuneCount | null; count: TuneCount | null; reps: TuneCount | null }

/** Only fixed single-movement targets: ranges, progressions and complex doses need their own editor. */
export function fixedRepTarget(step: ProgramStep): { value: number; suffix: string } | null {
  if (!['sets', 'emom'].includes(step.mode) || step.repProgression || step.parts?.length || step.roundMatrix?.length) return null;
  const match = /^(\d{1,3})(\s+[a-zA-Z][a-zA-Z\s]*)?$/.exec(step.reps?.trim() ?? '');
  if (!match || Number(match[1]) < 1) return null;
  return { value: Number(match[1]), suffix: match[2] ?? '' };
}

/** Used by the optimistic overlay; the database applies the same change to the session copy. */
export function applyTuneChange(step: ProgramStep, field: TuneField, value: number): ProgramStep {
  if (field !== 'reps') return { ...step, [field]: value };
  const target = fixedRepTarget(step);
  return target ? { ...step, reps: `${value}${target.suffix}`, doseOverride: null } : step;
}

/**
 * Live +/- controls for the movement on screen. Counts never drop below the round already reached,
 * so the clock and the current round stay where they are. A cap only moves when the step already has one;
 * turning it on or off is the pacing switch.
 */
export function tuneOptions(step: ProgramStep | null, segment: Segment | null): TuneOptions {
  if (!step || !segment) return { cap: null, count: null, reps: null };
  const cap = step.capSeconds ? { field: 'capSeconds' as const, value: step.capSeconds, min: 60, max: 5400, label: 'Time cap' } : null;
  let count: TuneCount | null = null;
  if (step.mode === 'emom' || step.mode === 'time') {
    count = { field: 'rounds', value: Math.max(1, step.rounds ?? 1), min: Math.max(1, segment.round?.current ?? 1), max: LIMITS.rounds[1], label: step.mode === 'emom' ? 'Intervals' : 'Rounds' };
  } else if (step.mode === 'sets' || step.mode === 'ladder') {
    count = { field: 'sets', value: Math.max(1, step.sets ?? 1), min: Math.max(1, segment.cycle?.current ?? 1), max: LIMITS.sets[1], label: step.mode === 'ladder' ? 'Times through' : 'Sets' };
  }
  const target = fixedRepTarget(step);
  const reps: TuneCount | null = target ? { field: 'reps', value: target.value, min: 1, max: 999, label: 'Target reps' } : null;
  return { cap, count, reps };
}

/** The next value for a +/- tap, or null when the tap would leave the allowed range. */
export function tuneStep(option: TuneCount, direction: 1 | -1): number | null {
  const next = option.value + direction * (option.field === 'capSeconds' ? 60 : 1);
  return next < option.min || next > option.max ? null : next;
}
