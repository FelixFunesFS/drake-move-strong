import { describe, expect, test } from 'bun:test';
import { defaultSkeleton, doseLabel, memberWorkoutItems, parseProgram, validateProgram, type ProgramContent, type ProgramStep } from '../src/lib/workoutProgram';
import { buildTimeline, estimateSeconds, formatClock, planCommand, resolvePosition, type ClockState } from '../src/lib/workoutTimeline';

const step = (overrides: Partial<ProgramStep>): ProgramStep => ({ id: overrides.id ?? 's', exerciseId: null, name: 'Swing', mode: 'sets', cues: [], ...overrides });
const program = (...steps: ProgramStep[]): ProgramContent => ({ blocks: [{ id: 'b', kind: 'capacity', title: 'Capacity', steps }] });
const running = (index: number, elapsedMs = 0, anchorAt = 0): ClockState => ({ status: 'running', index, elapsedMs, anchorAt });

describe('StrongFirst-friendly notation', () => {
  test('ladders, one-side work, EMOM and intervals read the way a coach writes them', () => {
    expect(doseLabel(step({ mode: 'ladder', ladder: '1, 2, 3', sets: 3 }))).toBe('(1, 2, 3) × 3');
    expect(doseLabel(step({ mode: 'sets', sets: 3, reps: '5', sides: 'each' }))).toBe('3 × 5L / 5R');
    expect(doseLabel(step({ mode: 'emom', reps: '10 swings', rounds: 10, workSeconds: 60 }))).toBe('10 swings · EMOM 10 min');
    expect(doseLabel(step({ mode: 'time', workSeconds: 30, restSeconds: 30, rounds: 4 }))).toBe('30s work / 30s rest × 4');
    expect(doseLabel(step({ mode: 'time', workSeconds: 120, rounds: 1 }))).toBe('2 min');
    expect(doseLabel(step({ mode: 'sets', sets: 3, reps: '5', doseOverride: '2 × 3 easy' }))).toBe('2 × 3 easy');
  });
});

describe('publish rules', () => {
  test('a private draft may be unfinished, but publishing needs a movement in every block', () => {
    const issues = validateProgram(defaultSkeleton());
    expect(issues).toHaveLength(4);
    expect(issues[0].message).toContain('has no movements yet');
    expect(validateProgram({ blocks: [] })[0].message).toBe('Add at least one block before publishing.');
  });
  test('impossible values are refused', () => {
    const messages = validateProgram(program(
      step({ id: 'a', name: '' }),
      step({ id: 'b', sets: -1 }),
      step({ id: 'c', mode: 'time', workSeconds: 0 }),
      step({ id: 'd', mode: 'ladder', ladder: 'one, two' }),
      step({ id: 'e', cues: ['1', '2', '3', '4', '5'] }),
    )).map(issue => issue.message);
    expect(messages).toEqual([
      'Unnamed movement: choose or type a movement.',
      'Swing: Sets must be a whole number from 1 to 50.',
      'Swing: set a work time of at least 1 second.',
      'Swing: enter ladder rungs such as 1, 2, 3.',
      'Swing: show at most 4 cues.',
    ]);
    expect(validateProgram(program(step({ mode: 'emom', rounds: 10, workSeconds: 60, reps: '10' })))).toEqual([]);
  });
  test('malformed stored content is read safely', () => {
    expect(parseProgram(null)).toEqual({ blocks: [] });
    const parsed = parseProgram({ blocks: [{ title: 'A', steps: [{ name: 'Swing', mode: 'nonsense', cues: [1, 'Snap the hips'], sets: '3' }, 7] }, 'x'] });
    expect(parsed.blocks).toHaveLength(1);
    expect(parsed.blocks[0].steps).toHaveLength(1);
    expect(parsed.blocks[0].steps[0]).toMatchObject({ name: 'Swing', mode: 'sets', cues: ['Snap the hips'], sets: null, sides: 'none' });
  });
});

describe('timeline', () => {
  test('EMOM becomes one timed segment per minute', () => {
    const timeline = buildTimeline(program(step({ mode: 'emom', rounds: 10, workSeconds: 60, reps: '10', prepSeconds: 10 })));
    expect(timeline.map(segment => segment.kind)).toEqual(['prep', ...Array(10).fill('work')]);
    expect(timeline[0].durationMs).toBe(10_000);
    expect(timeline[3].round).toEqual({ current: 3, total: 10, unit: 'Minute' });
    expect(estimateSeconds(program(step({ mode: 'emom', rounds: 10, workSeconds: 60 })))).toBe(600);
  });
  test('intervals rest between rounds but not after the last one', () => {
    const timeline = buildTimeline(program(step({ mode: 'time', workSeconds: 30, restSeconds: 15, rounds: 3 })));
    expect(timeline.map(segment => segment.kind)).toEqual(['work', 'rest', 'work', 'rest', 'work']);
  });
  test('one-side-at-a-time work runs left, switch, right', () => {
    const timeline = buildTimeline(program(step({ mode: 'time', workSeconds: 45, switchSeconds: 10, rounds: 1, sides: 'each' })));
    expect(timeline.map(segment => [segment.kind, segment.side, segment.durationMs])).toEqual([['work', 'Left', 45_000], ['switch', null, 10_000], ['work', 'Right', 45_000]]);
  });
  test('sets, ladders and stopwatch steps are open until the coach moves on; a cap turns them into a countdown', () => {
    const timeline = buildTimeline(program(step({ id: 'a', mode: 'ladder', ladder: '1,2,3', sets: 3 }), step({ id: 'b', mode: 'open' }), step({ id: 'c', mode: 'open', capSeconds: 300 })));
    expect(timeline.map(segment => segment.durationMs)).toEqual([null, null, 300_000]);
  });
});

describe('clock', () => {
  const timeline = buildTimeline(program(
    step({ id: 'a', mode: 'time', workSeconds: 30, restSeconds: 10, rounds: 2 }), // 0 work, 1 rest, 2 work
    step({ id: 'b', mode: 'sets', sets: 3, reps: '5' }),                          // 3 open
    step({ id: 'c', mode: 'time', workSeconds: 20, rounds: 1 }),                  // 4 work
  ));

  test('time comes from elapsed time, so a throttled screen catches up instead of drifting', () => {
    expect(resolvePosition(timeline, running(0), 12_000)).toMatchObject({ index: 0, elapsedMs: 12_000, remainingMs: 18_000 });
    // 55 seconds later without a single tick in between: work (30) + rest (10) are done, 15s into round 2.
    expect(resolvePosition(timeline, running(0), 55_000)).toMatchObject({ index: 2, elapsedMs: 15_000, remainingMs: 15_000 });
  });
  test('an open step waits for the coach however long the screen was asleep', () => {
    const position = resolvePosition(timeline, running(0), 3_600_000);
    expect(position.index).toBe(3);
    expect(position.remainingMs).toBeNull();
    expect(position.complete).toBe(false);
  });
  test('the session completes after the last timed step', () => {
    expect(resolvePosition(timeline, running(4), 20_000).complete).toBe(true);
  });
  test('pause holds the time; resume continues from it', () => {
    const paused: ClockState = { status: 'paused', index: 0, elapsedMs: 12_000, anchorAt: null };
    expect(resolvePosition(timeline, paused, 999_000)).toMatchObject({ index: 0, elapsedMs: 12_000 });
    expect(planCommand(timeline, paused, 999_000, 'toggle')).toEqual({ command: 'start', index: 0, elapsedMs: 12_000 });
    expect(planCommand(timeline, running(0), 12_400, 'toggle')).toEqual({ command: 'pause', index: 0, elapsedMs: 12_400 });
  });
  test('nothing starts by itself: a ready session stays at zero', () => {
    const ready: ClockState = { status: 'ready', index: 0, elapsedMs: 0, anchorAt: null };
    expect(resolvePosition(timeline, ready, 500_000)).toMatchObject({ index: 0, elapsedMs: 0 });
    expect(planCommand(timeline, ready, 500_000, 'toggle')).toEqual({ command: 'start', index: 0, elapsedMs: 0 });
  });
  test('next, previous, repeat and skip follow the timeline', () => {
    expect(planCommand(timeline, running(0), 5_000, 'next')).toEqual({ command: 'seek', index: 1, elapsedMs: 0 });
    // Early in a segment "previous" goes back one; later it restarts the current one.
    expect(planCommand(timeline, running(1), 2_000, 'previous')).toEqual({ command: 'seek', index: 0, elapsedMs: 0 });
    expect(planCommand(timeline, running(1), 8_000, 'previous')).toEqual({ command: 'seek', index: 1, elapsedMs: 0 });
    expect(planCommand(timeline, running(2), 4_000, 'repeat')).toEqual({ command: 'seek', index: 0, elapsedMs: 0 });
    expect(planCommand(timeline, running(0), 4_000, 'skip')).toEqual({ command: 'seek', index: 3, elapsedMs: 0 });
    expect(planCommand(timeline, running(4), 1_000, 'next')).toEqual({ command: 'seek', index: 5, elapsedMs: 0 });
    expect(planCommand(timeline, running(3), 9_000, { goto: 99 })).toEqual({ command: 'seek', index: 5, elapsedMs: 0 });
  });
  test('an ended session accepts no further commands', () => {
    expect(planCommand(timeline, { status: 'ended', index: 2, elapsedMs: 0, anchorAt: null }, 0, 'toggle')).toBeNull();
  });
  test('countdowns round up, stopwatches round down', () => {
    expect(formatClock(900, true)).toBe('00:01');
    expect(formatClock(900)).toBe('00:00');
    expect(formatClock(3_725_000)).toBe('1:02:05');
  });
});

describe('member view of an assigned version', () => {
  test('steps become a simple follow-along list', () => {
    const items = memberWorkoutItems(program(
      step({ id: 'a', name: 'Goblet squat', mode: 'sets', sets: 3, reps: '5', restSeconds: 60, cues: ['Root through the feet'] }),
      step({ id: 'b', name: 'Farmer carry', mode: 'time', workSeconds: 45, restSeconds: 45, rounds: 3 }),
    ));
    expect(items[0]).toMatchObject({ block: 'Capacity', name: 'Goblet squat', dose: '3 × 5', sets: 3, reps: '5', durationSeconds: null, restSeconds: 60 });
    expect(items[1]).toMatchObject({ name: 'Farmer carry', sets: 3, durationSeconds: 45, restSeconds: 45 });
  });
});
