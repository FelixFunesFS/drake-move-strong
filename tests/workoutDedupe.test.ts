import { describe, expect, it } from 'bun:test';
import { canonicalMovementKey, dedupeMovements, type ProgramContent, type ProgramStep } from '../src/lib/workoutProgram';

const step = (id: string, name: string, extra: Partial<ProgramStep> = {}): ProgramStep => ({
  id,
  exerciseId: null,
  name,
  mode: 'sets',
  sets: 3,
  reps: '10',
  sides: 'none',
  cues: [],
  ...extra,
});

describe('workout movement deduplication', () => {
  it('normalizes KB/kettlebell aliases and plurals to one canonical key', () => {
    expect(canonicalMovementKey('KB swings')).toBe('kettlebell swing');
    expect(canonicalMovementKey('Kettlebell Swing')).toBe('kettlebell swing');
    expect(canonicalMovementKey('Swings')).toBe('kettlebell swing');
    expect(canonicalMovementKey('Step-ups')).toBe('step up');
  });

  it('merges duplicate movements within the same step and block and uses studio names', () => {
    const draft: ProgramContent = {
      blocks: [
        {
          id: 'b1',
          kind: 'capacity',
          title: 'Circuit',
          steps: [
            step('s1', 'KB swings'),
            step('s2', 'Kettlebell Swings'),
            step('s3', 'Circuit', {
              mode: 'ladder',
              roundMatrix: [
                { name: 'Swings', reps: ['10', '8', '6'] },
                { name: 'KB Swing', reps: ['10', '8', '6'] },
                { name: 'Goblet Squats', reps: ['5', '3', '1'] },
              ],
            }),
          ],
        },
      ],
    };
    const result = dedupeMovements(draft, { studioNames: ['Kettlebell Swing', 'Goblet Squat'], mode: 'replace' });
    expect(result.program.blocks[0].steps).toHaveLength(2);
    expect(result.program.blocks[0].steps[0].name).toBe('Kettlebell Swing');
    expect(result.program.blocks[0].steps[1].roundMatrix?.map(r => r.name)).toEqual(['Kettlebell Swing', 'Goblet Squat']);
    expect(result.notices.filter(n => n.reason === 'merged')).toHaveLength(2);
  });

  it('skips movements already in the existing workout on Add and returns them so the coach can keep them on purpose', () => {
    const existing: ProgramContent = {
      blocks: [{ id: 'e1', kind: 'primer', title: 'Warm-Up', steps: [step('es1', 'Kettlebell Swing')] }],
    };
    const draft: ProgramContent = {
      blocks: [
        {
          id: 'd1',
          kind: 'strength',
          title: 'Main',
          steps: [step('ds1', 'KB swings'), step('ds2', 'Goblet Squat')],
        },
      ],
    };
    const result = dedupeMovements(draft, { existing, studioNames: ['Kettlebell Swing'], mode: 'add' });
    expect(result.program.blocks[0].steps.map(s => s.name)).toEqual(['Goblet Squat']);
    expect(result.skippedSteps).toHaveLength(1);
    expect(result.skippedSteps[0].step.name).toBe('Kettlebell Swing');
    expect(result.skippedSteps[0].existingLocation).toContain('Warm-Up');
  });
});