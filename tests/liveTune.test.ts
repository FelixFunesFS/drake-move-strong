import { describe, expect, it } from 'vitest';
import { tuneOptions, tuneStep } from '@/lib/liveTune';
import type { ProgramStep } from '@/lib/workoutProgram';
import type { Segment } from '@/lib/workoutTimeline';

const step = (extra: Partial<ProgramStep>): ProgramStep => ({ id: 's', exerciseId: null, name: 'Swing', mode: 'emom', cues: [], ...extra });
const seg = (extra: Partial<Segment>) => ({ round: null, cycle: null, ...extra }) as Segment;

describe('live tune', () => {
  it('never cuts rounds below the round already reached', () => {
    const { count } = tuneOptions(step({ rounds: 5 }), seg({ round: { current: 5, total: 5, unit: 'Minute' } }));
    expect(tuneStep(count!, -1)).toBeNull();
    expect(tuneStep(count!, 1)).toBe(6);
  });
  it('moves an existing cap a minute at a time, never below one minute', () => {
    const { cap } = tuneOptions(step({ mode: 'ladder', ladder: '2,4,6', capSeconds: 60 }), seg({}));
    expect(tuneStep(cap!, -1)).toBeNull();
    expect(tuneStep(cap!, 1)).toBe(120);
  });
  it('offers no cap change on a coach-led ladder', () => {
    expect(tuneOptions(step({ mode: 'ladder', ladder: '2,4,6', sets: 2 }), seg({ cycle: { current: 2, total: 2 } }))).toMatchObject({ cap: null, count: { field: 'sets', min: 2 } });
  });
});
