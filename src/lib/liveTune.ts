import { LIMITS, type ProgramStep } from '@/lib/workoutProgram';
import type { Segment } from '@/lib/workoutTimeline';

export type TuneField = 'capSeconds' | 'rounds' | 'sets';
export interface TuneCount { field: TuneField; value: number; min: number; max: number; label: string }
export interface TuneOptions { cap: TuneCount | null; count: TuneCount | null }

/**
 * Live +/- controls for the movement on screen. Counts never drop below the round already reached,
 * so the clock and the current round stay where they are. A cap only moves when the step already has one;
 * turning it on or off is the pacing switch.
 */
export function tuneOptions(step: ProgramStep | null, segment: Segment | null): TuneOptions {
  if (!step || !segment) return { cap: null, count: null };
  const cap = step.capSeconds ? { field: 'capSeconds' as const, value: step.capSeconds, min: 60, max: 5400, label: 'Time cap' } : null;
  let count: TuneCount | null = null;
  if (step.mode === 'emom' || step.mode === 'time') {
    count = { field: 'rounds', value: Math.max(1, step.rounds ?? 1), min: Math.max(1, segment.round?.current ?? 1), max: LIMITS.rounds[1], label: step.mode === 'emom' ? 'Intervals' : 'Rounds' };
  } else if (step.mode === 'sets' || step.mode === 'ladder') {
    count = { field: 'sets', value: Math.max(1, step.sets ?? 1), min: Math.max(1, segment.cycle?.current ?? 1), max: LIMITS.sets[1], label: step.mode === 'ladder' ? 'Times through' : 'Sets' };
  }
  return { cap, count };
}

/** The next value for a +/- tap, or null when the tap would leave the allowed range. */
export function tuneStep(option: TuneCount, direction: 1 | -1): number | null {
  const next = option.value + direction * (option.field === 'capSeconds' ? 60 : 1);
  return next < option.min || next > option.max ? null : next;
}
