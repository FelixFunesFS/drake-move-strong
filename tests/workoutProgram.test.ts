import { describe, expect, test } from 'bun:test';
import { blankMatrix, defaultSkeleton, doseLabel, memberWorkoutItems, modeDefaults, parseProgram, starterFields, stepFromMovement, validateProgram, type ProgramContent, type ProgramStep } from '../src/lib/workoutProgram';
import { buildTimeline, estimateSeconds, formatClock, nextLabel, planCommand, resolvePosition, stepOutline, type ClockState } from '../src/lib/workoutTimeline';

const step = (overrides: Partial<ProgramStep>): ProgramStep => ({ id: overrides.id ?? 's', exerciseId: null, name: 'Swing', mode: 'sets', cues: [], ...overrides });
const program = (...steps: ProgramStep[]): ProgramContent => ({ blocks: [{ id: 'b', kind: 'capacity', title: 'Capacity', steps }] });
const running = (index: number, elapsedMs = 0, anchorAt = 0): ClockState => ({ status: 'running', index, elapsedMs, anchorAt });

describe('StrongFirst-friendly notation', () => {
  test('ladders, one-side work, EMOM and intervals read the way a coach writes them', () => {
    expect(doseLabel(step({ mode: 'ladder', ladder: '1, 2, 3', sets: 3 }))).toBe('(1, 2, 3) × 3');
    expect(doseLabel(step({ mode: 'sets', sets: 3, reps: '5', sides: 'each' }))).toBe('3 × 5L / 5R');
    expect(doseLabel(step({ mode: 'emom', reps: '10 swings', rounds: 10, workSeconds: 60 }))).toBe('10 swings · EMOM 10 min');
    expect(doseLabel(step({ mode: 'emom', rounds: 6, workSeconds: 60, repProgression: { start: 10, step: 2, unit: 'swings' } }))).toBe('10 swings, +2 each minute · EMOM 6 min');
    expect(doseLabel(step({ mode: 'emom', rounds: 4, workSeconds: 45, repProgression: { start: 20, step: -5, unit: 'reps' } }))).toBe('20 reps, −5 each interval · every 45s × 4');
    expect(doseLabel(step({ mode: 'time', workSeconds: 30, restSeconds: 30, rounds: 4 }))).toBe('30s work / 30s rest × 4');
    expect(doseLabel(step({ mode: 'time', workSeconds: 120, rounds: 1 }))).toBe('2 min');
    expect(doseLabel(step({ mode: 'sets', sets: 3, reps: '5', doseOverride: '2 × 3 easy' }))).toBe('2 × 3 easy');
  });
});

describe('publish rules', () => {
  test('empty placeholder blocks never block publishing, but a workout needs one movement', () => {
    expect(validateProgram(defaultSkeleton())).toEqual([{ message: 'Add at least one movement before publishing.' }]);
    expect(validateProgram({ blocks: [] })[0].message).toBe('Add at least one movement before publishing.');
    const filled = program(step({}));
    expect(validateProgram({ blocks: [...filled.blocks, ...defaultSkeleton().blocks] })).toEqual([]);
  });
  test('a complex lists at most 6 movements of 1 to 40 characters', () => {
    const issues = (parts: string[]) => validateProgram(program(step({ parts }))).map(issue => issue.message);
    expect(issues(['Clean', 'Press', 'Front squat'])).toEqual([]);
    expect(issues(Array(7).fill('Clean'))).toEqual(['Swing: a complex lists up to 6 movements of 1 to 40 characters each.']);
    expect(issues(['Clean', ' '])).toHaveLength(1);
    expect(issues(['x'.repeat(41)])).toHaveLength(1);
    const parsed = parseProgram({ blocks: [{ id: 'b', title: 'A', steps: [{ id: 's', name: 'Complex', mode: 'sets', parts: ['Clean', 7, 'Press'] }, { id: 't', name: 'Swing', mode: 'sets' }] }] });
    expect(parsed.blocks[0].steps.map(item => item.parts)).toEqual([['Clean', 'Press'], null]);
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
  test('progressions must produce a safe, concrete target in every interval', () => {
    expect(validateProgram(program(step({ mode: 'emom', rounds: 4, workSeconds: 60, repProgression: { start: 10, step: 2, unit: 'swings' } })))).toEqual([]);
    const messages = validateProgram(program(
      step({ id: 'a', mode: 'emom', rounds: 4, workSeconds: 60, repProgression: { start: 5, step: -2, unit: 'reps' } }),
      step({ id: 'b', mode: 'emom', rounds: 4, workSeconds: 60, repProgression: { start: 10, step: 0, unit: 'reps' } }),
    )).map(issue => issue.message);
    expect(messages).toContain('Swing: the progression must stay between 1 and 99 reps across all 4 intervals.');
    expect(messages).toContain('Swing: rep change must be a non-zero whole number from -50 to 50.');
  });
  test('progression content is parsed defensively', () => {
    const parsed = parseProgram({ blocks: [{ title: 'A', steps: [{ name: 'Swing', mode: 'emom', repProgression: { start: 10.4, step: -2.2, unit: 'swings' }, loadSequence: ['16 kg', 20, '24 kg'] }] }] });
    expect(parsed.blocks[0].steps[0].repProgression).toEqual({ start: 10, step: -2, unit: 'swings' });
    expect(parsed.blocks[0].steps[0].loadSequence).toEqual(['16 kg', '24 kg']);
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
    expect(timeline.slice(1).every(segment => segment.dose === '10')).toBe(true);
    expect(estimateSeconds(program(step({ mode: 'emom', rounds: 10, workSeconds: 60 })))).toBe(600);
  });
  test('progressive EMOM resolves exact reps and loads for each minute', () => {
    const timeline = buildTimeline(program(step({
      mode: 'emom', rounds: 4, workSeconds: 60, load: 'Moderate bell', loadSequence: ['16 kg', '20 kg'],
      repProgression: { start: 10, step: 2, unit: 'swings' },
    })));
    expect(timeline.map(segment => segment.dose)).toEqual(['10 swings', '12 swings', '14 swings', '16 swings']);
    expect(timeline.map(segment => segment.load)).toEqual(['16 kg', '20 kg', 'Moderate bell', 'Moderate bell']);
    expect(nextLabel(timeline[1])).toBe('Swing · Minute 2 of 4 · 12 swings · 20 kg');
  });
  test('descending EMOM resolves the actual target instead of asking athletes to calculate it', () => {
    const timeline = buildTimeline(program(step({ mode: 'emom', rounds: 4, workSeconds: 60, repProgression: { start: 20, step: -5, unit: 'reps' } })));
    expect(timeline.map(segment => segment.dose)).toEqual(['20 reps', '15 reps', '10 reps', '5 reps']);
  });
  test('a pyramid becomes discrete open rungs, repeats its load sequence, and rests between ladders', () => {
    const timeline = buildTimeline(program(step({
      mode: 'ladder', ladder: '2, 4, 2', sets: 2, restSeconds: 30, loadSequence: ['16 kg', '24 kg', '16 kg'],
    })));
    expect(timeline.map(segment => segment.kind)).toEqual(['work', 'work', 'work', 'rest', 'work', 'work', 'work']);
    expect(timeline.filter(segment => segment.kind === 'work').map(segment => segment.dose)).toEqual(['2 reps', '4 reps', '2 reps', '2 reps', '4 reps', '2 reps']);
    expect(timeline.filter(segment => segment.kind === 'work').map(segment => segment.load)).toEqual(['16 kg', '24 kg', '16 kg', '16 kg', '24 kg', '16 kg']);
    expect(timeline[4]).toMatchObject({ round: { current: 1, total: 3, unit: 'Rung' }, cycle: { current: 2, total: 2 } });
    expect(estimateSeconds(program(step({ mode: 'ladder', ladder: '1, 2', sets: 2, restSeconds: 30 })))).toBe(60);
  });
  test('a live dose override stays authoritative on every resolved rung', () => {
    const timeline = buildTimeline(program(step({ mode: 'ladder', ladder: '1, 2, 3', sets: 1, doseOverride: 'Easy pace · crisp reps' })));
    expect(timeline.map(segment => segment.dose)).toEqual(['Easy pace · crisp reps', 'Easy pace · crisp reps', 'Easy pace · crisp reps']);
  });
  test('an existing whole-ladder cap is not multiplied by its rungs', () => {
    const timeline = buildTimeline(program(step({ mode: 'ladder', ladder: '2, 4, 6, 4, 2', sets: 2, capSeconds: 300 })));
    expect(timeline).toHaveLength(1);
    expect(timeline[0].durationMs).toBe(300_000);
    expect(estimateSeconds(program(step({ mode: 'ladder', ladder: '2, 4, 6, 4, 2', sets: 2, capSeconds: 300 })))).toBe(300);
  });
  test('a time cap makes a ladder self-paced: one countdown with every rung and load on screen', () => {
    const [segment, ...rest] = buildTimeline(program(step({
      name: 'Double clean', mode: 'ladder', ladder: '2, 4, 6, 4, 2', sets: 2, restSeconds: 60, capSeconds: 720,
      loadSequence: ['16 kg', '20 kg', '24 kg', '20 kg'], load: 'Moderate bell',
    })));
    expect(rest).toHaveLength(0);
    expect(segment).toMatchObject({ kind: 'work', selfPaced: true, durationMs: 720_000, round: null, side: null, dose: '2 times through · rest 1 min between', load: 'Moderate bell' });
    expect(segment.rail).toEqual({ name: 'Rung', unit: 'reps', items: [
      { value: '2', load: '16 kg' }, { value: '4', load: '20 kg' }, { value: '6', load: '24 kg' }, { value: '4', load: '20 kg' }, { value: '2', load: null },
    ] });
    expect(nextLabel(segment)).toBe('Double clean · (2, 4, 6, 4, 2) × 2 · Moderate bell · self-paced 12:00');
    // One side at a time stays one board; the unit says so instead of splitting the countdown.
    expect(buildTimeline(program(step({ mode: 'ladder', ladder: '1, 2, 3', sides: 'each', capSeconds: 300 })))[0]).toMatchObject({ selfPaced: true, dose: '', rail: { unit: 'per side' } });
  });
  test('coach-led ladders and progressive EMOMs keep the whole progression in view', () => {
    const ladder = buildTimeline(program(step({ mode: 'ladder', ladder: '1, 2, 3', sets: 2, restSeconds: 30 })));
    expect(ladder.every(segment => !segment.selfPaced && segment.rail?.items.map(item => item.value).join() === '1,2,3')).toBe(true);
    expect(ladder[1].round?.current).toBe(2);
    expect(ladder.slice(0, 2).map(segment => segment.dose)).toEqual(['1 rep', '2 reps']);
    const emom = buildTimeline(program(step({ mode: 'emom', rounds: 4, workSeconds: 60, loadSequence: ['16 kg'], repProgression: { start: 20, step: -5, unit: 'swings' } })));
    expect(emom[0].rail).toEqual({ name: 'Minute', unit: 'swings', items: [{ value: '20', load: '16 kg' }, { value: '15', load: null }, { value: '10', load: null }, { value: '5', load: null }] });
    // Nothing to compare: the same reps every minute, a single rung, an EMOM too long to read, or a dose the coach rewrote.
    expect(buildTimeline(program(step({ mode: 'emom', rounds: 10, workSeconds: 60, reps: '10 swings' })))[0].rail).toBeNull();
    expect(buildTimeline(program(step({ mode: 'ladder', ladder: '5', capSeconds: 300 })))[0]).toMatchObject({ selfPaced: true, rail: null, dose: '(5) × 1' });
    expect(buildTimeline(program(step({ mode: 'emom', rounds: 13, workSeconds: 60, repProgression: { start: 1, step: 1, unit: 'reps' } })))[0].rail).toBeNull();
    expect(buildTimeline(program(step({ mode: 'ladder', ladder: '1, 2, 3', capSeconds: 300, doseOverride: 'Easy singles' })))[0]).toMatchObject({ rail: null, dose: 'Easy singles' });
  });
  test('a complex carries its movements, in order, through every segment and summary', () => {
    const complex = step({ name: 'Armor building complex', mode: 'sets', sets: 5, reps: '', capSeconds: 600, parts: [' 2 cleans ', '1 press', '3 front squats'] });
    const timeline = buildTimeline(program(complex));
    expect(timeline[0]).toMatchObject({ parts: ['2 cleans', '1 press', '3 front squats'], dose: '5 rounds', durationMs: 600_000, selfPaced: false });
    expect(stepOutline(timeline)[0].dose).toBe('2 cleans + 1 press + 3 front squats · 5 rounds');
    expect(memberWorkoutItems(program(complex))[0].dose).toBe('2 cleans + 1 press + 3 front squats · 5 rounds');
    expect(buildTimeline(program(step({ mode: 'sets', sets: 3, reps: '5' })))[0].parts).toEqual([]);
  });
  test('the outline retains the whole prescription rather than only the first rung', () => {
    expect(stepOutline(buildTimeline(program(step({ mode: 'ladder', ladder: '2, 4, 2', sets: 2 }))))[0].dose).toBe('(2, 4, 2) × 2');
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
    expect(timeline.map(segment => segment.durationMs)).toEqual([...Array(10).fill(null), 300_000]);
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

describe('multi-movement round matrix', () => {
  const matrix = [
    { name: 'Swings', reps: ['10', '9', '10'] },
    { name: 'Squats', reps: ['2', '1', '2'] },
    { name: 'Clean & Press', reps: ['3', '2', '3'] },
  ];

  test('validates synchronized rounds and rejects mismatched round counts', () => {
    const valid = program(step({ id: 'm1', name: 'Circuit', mode: 'ladder', ladder: null, roundMatrix: matrix, capSeconds: 600 }));
    expect(validateProgram(valid)).toEqual([]);

    const mismatched = program(step({
      id: 'm2', name: 'Broken', mode: 'ladder', ladder: null,
      roundMatrix: [{ name: 'Swings', reps: ['10', '9', '10'] }, { name: 'Squats', reps: ['2', '1'] }],
    }));
    expect(validateProgram(mismatched).some(i => i.message.includes('same number of rounds'))).toBe(true);
  });

  test('builds a self-paced countdown with all round columns when capped, or coach-led rounds when uncapped', () => {
    const capped = buildTimeline(program(step({ id: 'm1', name: 'Circuit', mode: 'ladder', ladder: null, roundMatrix: matrix, capSeconds: 600 })));
    expect(capped).toHaveLength(1);
    expect(capped[0].selfPaced).toBe(true);
    expect(capped[0].rail?.name).toBe('Round');
    expect(capped[0].rail?.items).toHaveLength(3);
    expect(capped[0].rail?.items[0].lines).toEqual([
      { reps: '10', name: 'Swings' },
      { reps: '2', name: 'Squats' },
      { reps: '3', name: 'Clean & Press' },
    ]);

    const coachLed = buildTimeline(program(step({ id: 'm1', name: 'Circuit', mode: 'ladder', ladder: null, roundMatrix: matrix, sets: 1 })));
    expect(coachLed).toHaveLength(3);
    expect(coachLed[1].round).toEqual({ current: 2, total: 3, unit: 'Round' });
    expect(coachLed[1].dose).toBe('9 Swings · 1 Squats · 2 Clean & Press');
  });
});

describe('Builder fields: suggested values and examples', () => {
  test('switching the timer type keeps what the coach entered and reports only what the app filled in', () => {
    const entered = modeDefaults(step({ mode: 'open', sets: 4, reps: '8', restSeconds: 90 }), 'sets');
    expect(entered).toEqual({ patch: { mode: 'sets' }, suggested: [] });

    const blank = modeDefaults(step({ mode: 'open' }), 'sets');
    expect(blank.patch).toEqual({ mode: 'sets', sets: 3, reps: '5', restSeconds: 60 });
    expect(blank.suggested).toEqual(['sets', 'reps', 'restSeconds']);

    const emom = modeDefaults(step({ mode: 'time', workSeconds: 30, rounds: 6, restSeconds: 30 }), 'emom');
    expect(emom.patch).toEqual({ mode: 'emom', reps: '10 reps', prepSeconds: 10, workSeconds: 60 });
    expect(emom.suggested).toEqual(['reps', 'prepSeconds', 'workSeconds']);
  });

  test('rungs and round tables are never invented: a ladder starts without rungs and a table without sample movements', () => {
    const ladder = modeDefaults(step({ mode: 'sets', sets: 3, reps: '5', restSeconds: 60 }), 'ladder');
    expect(ladder.patch).toEqual({ mode: 'ladder' });
    expect('ladder' in ladder.patch).toBe(false);

    expect(blankMatrix()).toEqual([{ name: '', reps: [] }, { name: '', reps: [] }]);
    expect(blankMatrix(['2 cleans', ' 1 press ', ''])).toEqual([{ name: '2 cleans', reps: [] }, { name: '1 press', reps: [] }]);
    const unfinished = validateProgram(program(step({ mode: 'ladder', sets: 1, roundMatrix: blankMatrix() })));
    expect(unfinished.map(issue => issue.message)).toEqual(['Swing: each movement in a round matrix is 1 to 40 characters.']);
  });

  test('a new movement reports the starting dose it was given', () => {
    expect(starterFields(stepFromMovement(null, 'Goblet squat'))).toEqual(['sets', 'reps', 'restSeconds']);
  });
});
