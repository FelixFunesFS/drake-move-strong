import { describe, expect, it } from 'vitest';
import { applyTuneChange, fixedRepTarget, tuneOptions, tuneStep } from '@/lib/liveTune';
import { doseLabel, roundDose, type ProgramStep } from '@/lib/workoutProgram';
import { buildTimeline } from '@/lib/workoutTimeline';

const step = (extra: Partial<ProgramStep> = {}): ProgramStep => ({ id: 's', exerciseId: null, name: 'Swing', mode: 'emom', rounds: 8, workSeconds: 60, reps: '10 swings', cues: [], ...extra });
const segment = (s: ProgramStep) => buildTimeline({ blocks: [{ id: 'b', kind: 'strength', title: 'Strength', steps: [s] }] }).find(item => item.kind === 'work') ?? null;

describe('live class rep targets', () => {
  it('changes 10 swings to 8 swings without adding or removing an interval', () => {
    const original = step();
    const changed = applyTuneChange(original, 'reps', 8);
    expect(changed.reps).toBe('8 swings');
    expect(changed.rounds).toBe(8);
    expect(roundDose(changed, 3)).toBe('8 swings');
    expect(segment(changed)?.durationMs).toBe(segment(original)?.durationMs);
    expect(original.reps).toBe('10 swings');
  });
  it('clears stale live wording so sets display the new room-wide target', () => {
    const changed = applyTuneChange(step({ mode: 'sets', sets: 3, reps: '5', doseOverride: '3 × 5' }), 'reps', 6);
    expect(doseLabel(changed)).toBe('3 × 6');
    expect(changed.doseOverride).toBeNull();
  });
  it('keeps target reps separate from interval count and bounds the stepper', () => {
    const options = tuneOptions(step(), segment(step()));
    expect(options.count?.value).toBe(8);
    expect(options.reps?.value).toBe(10);
    if (!options.reps) throw new Error('Expected a fixed rep control');
    expect(tuneStep(options.reps, 1)).toBe(11);
    expect(tuneStep({ ...options.reps, value: 1 }, -1)).toBeNull();
    expect(tuneStep({ ...options.reps, value: 999 }, 1)).toBeNull();
  });
  it('never flattens ranges, progressions, ladders or complex movement targets', () => {
    for (const extra of [
      { reps: '8-10' }, { reps: '5L / 5R' }, { reps: '0' },
      { repProgression: { start: 10, step: 1, unit: 'swings' } },
      { mode: 'ladder' as const, ladder: '2,4,6' },
      { parts: ['2 cleans', '1 press'] },
      { roundMatrix: [{ name: 'Swing', reps: ['10', '8'] }] },
    ]) expect(fixedRepTarget(step(extra))).toBeNull();
  });
});