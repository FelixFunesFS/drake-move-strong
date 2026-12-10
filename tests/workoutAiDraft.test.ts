import { describe, expect, test } from 'bun:test';
import { validateAiDraft, type AiDraft, type AiDraftStep } from '../supabase/functions/draft-workout/draftPolicy';

const step = (overrides: Partial<AiDraftStep> = {}): AiDraftStep => ({
  name: 'Kettlebell Swing', mode: 'emom', sets: null, reps: '10 swings', ladder: null,
  roundMatrix: null, repProgression: null, loadSequence: null, parts: null, sides: 'none',
  rounds: 5, workSeconds: 60, restSeconds: 0, prepSeconds: 10, switchSeconds: null,
  capSeconds: null, load: 'Moderate bell', cues: ['Snap the hips'], regression: null,
  stop: 'Stop when speed changes.', ...overrides,
});
const draft = (steps: AiDraftStep[]): AiDraft => ({
  name: 'Test workout', description: '', questions: [],
  blocks: [{ kind: 'capacity', title: 'Ballistics & Capacity', steps }],
});

describe('AI workout structure guards', () => {
  test('accepts a synchronized multi-movement pyramid table with a self-paced cap and per-round loads', () => {
    const table = step({
      name: 'Swing and squat pyramid', mode: 'ladder', reps: null, rounds: null, workSeconds: null,
      prepSeconds: null, sets: 1, capSeconds: 600,
      roundMatrix: [
        { name: 'Kettlebell Swing', reps: ['10', '8', '6', '8', '10'] },
        { name: 'Goblet Squat', reps: ['2', '1', '1', '1', '2'] },
      ],
      loadSequence: ['16 kg', '20 kg', '24 kg', '20 kg', '16 kg'],
    });
    expect(validateAiDraft(draft([table]))).toEqual([]);
  });

  test('rejects uneven tables, duplicate movements and conflicting ladder fields', () => {
    const base = {
      name: 'Circuit', mode: 'ladder' as const, reps: null, rounds: null, workSeconds: null,
      prepSeconds: null, sets: 1, capSeconds: 600,
    };
    expect(validateAiDraft(draft([step({ ...base, roundMatrix: [
      { name: 'Swings', reps: ['10', '8', '6'] }, { name: 'Squats', reps: ['5', '3'] },
    ] })]))).toContain('block 1, step 1: matrix rows have different round counts');
    expect(validateAiDraft(draft([step({ ...base, roundMatrix: [
      { name: 'Swings', reps: ['10', '8'] }, { name: ' swings ', reps: ['5', '3'] },
    ] })]))).toContain('block 1, step 1: matrix contains a duplicate movement');
    expect(validateAiDraft(draft([step({ ...base, ladder: '2, 4, 2', roundMatrix: [
      { name: 'Swings', reps: ['10', '8'] }, { name: 'Squats', reps: ['5', '3'] },
    ] })]))).toContain('block 1, step 1: roundMatrix and ladder are mutually exclusive');
  });

  test('accepts exact ascending and descending EMOM targets and rejects a progression below one rep', () => {
    expect(validateAiDraft(draft([step({ reps: null, repProgression: { start: 5, step: 1, unit: 'swings' } })]))).toEqual([]);
    expect(validateAiDraft(draft([step({ reps: null, repProgression: { start: 10, step: -2, unit: 'swings' } })]))).toEqual([]);
    expect(validateAiDraft(draft([step({ reps: null, repProgression: { start: 5, step: -2, unit: 'swings' } })])))
      .toContain('block 1, step 1: repProgression leaves the 1–99 target range');
    expect(validateAiDraft(draft([step({ repProgression: { start: 5, step: 0, unit: 'swings' } })])))
      .toContain('block 1, step 1: repProgression cannot have zero change');
  });

  test('keeps single-movement rungs, complexes and timed steps structurally valid', () => {
    expect(validateAiDraft(draft([
      step({ name: 'Clean & Press', mode: 'ladder', ladder: '2, 4, 6, 4, 2', reps: null, rounds: null, workSeconds: null, prepSeconds: null, sets: 1 }),
      step({ name: 'Armor building complex', mode: 'sets', sets: 4, reps: null, rounds: null, workSeconds: null, prepSeconds: null, parts: ['2 cleans', '1 press', '3 front squats'] }),
      step({ name: 'Crawl', mode: 'time', workSeconds: 40, restSeconds: 20, rounds: 3 }),
    ]))).toEqual([]);
  });

  test('refuses time caps on timer-driven EMOM and interval steps', () => {
    expect(validateAiDraft(draft([step({ capSeconds: 600 })])))
      .toContain('block 1, step 1: capSeconds is not supported for this timer type');
  });
});

import { repairAiDraft } from '../supabase/functions/draft-workout/draftPolicy';
test('a one-movement rep table becomes a single-movement ladder', () => {
  const s = { name: 'Swing', mode: 'ladder', roundMatrix: [{ name: 'Swing', reps: ['10', '8', '6'] }], ladder: null, parts: null, sets: null, reps: null } as never;
  const out = repairAiDraft({ name: 'x', description: '', questions: [], blocks: [{ kind: 'capacity', title: 'B', steps: [s] }] });
  expect(out.blocks[0].steps[0]).toMatchObject({ mode: 'ladder', ladder: '10, 8, 6', roundMatrix: null });
});
