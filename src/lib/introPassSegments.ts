import type { SnapshotReport } from './pulseSnapshot';

export const INTRO_PASS_SEGMENTS = [
  ['all', 'All intro passes'],
  ['three', '3+ classes left'],
  ['two', '2 classes left'],
  ['one', '1 class left'],
  ['zero', 'No classes left'],
  ['unknown', 'Not supplied'],
] as const;
export type IntroPassSegment = typeof INTRO_PASS_SEGMENTS[number][0];

/** Remaining punches are source facts, not evidence of bookings or conversions. */
export function introPassSegment(pass: Pick<SnapshotReport['passes'][number], 'punches'>): Exclude<IntroPassSegment, 'all'> {
  if (pass.punches === null || !Number.isFinite(pass.punches) || pass.punches < 0) return 'unknown';
  if (pass.punches === 0) return 'zero';
  if (pass.punches === 1) return 'one';
  if (pass.punches === 2) return 'two';
  return 'three';
}