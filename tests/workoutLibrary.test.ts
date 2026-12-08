import { expect, test } from 'bun:test';
import { runsSession } from '../src/lib/sessionStaff';
import { matchesWorkoutSearch } from '../src/lib/workoutLibrary';
import { parseProgram } from '../src/lib/workoutProgram';

const workout = { name: 'Morning practice', description: 'Hinge power', classType: 'KB Strong', author: 'David Drake', focus: null, level: null, coachNotes: null, content: parseProgram({ blocks: [{ id: 'b', kind: 'strength', title: 'Strength', steps: [{ id: 's', name: 'Complex', mode: 'emom', cues: ['Keep ribs down'], parts: ['2 cleans', '1 press'], roundMatrix: [{ name: 'Swings', reps: ['10'] }] }] }] }) };
test('workout search finds movements, cues, class type, timer structure and coach', () => {
  for (const term of ['swings', 'ribs down', 'kb strong', 'emom', 'david', 'cleans', 'press']) expect(matchesWorkoutSearch(workout, term)).toBe(true);
  expect(matchesWorkoutSearch(workout, 'crawl')).toBe(false);
});
test('search is case-insensitive and combines words across fields', () => {
  expect(matchesWorkoutSearch(workout, ' SWINGS  David ')).toBe(true);
  expect(matchesWorkoutSearch(workout, 'swings crawl')).toBe(false);
  expect(matchesWorkoutSearch(workout, '  ')).toBe(true);
});
test('session assignment still includes substitute, recurring coach and admin only', () => {
  const session = { coach_id: 'sub', classes: { coach_id: 'regular' } };
  expect(runsSession(session, 'sub', false)).toBe(true);
  expect(runsSession(session, 'regular', false)).toBe(true);
  expect(runsSession(session, 'someone-else', false)).toBe(false);
  expect(runsSession(session, undefined, false)).toBe(false);
  expect(runsSession(session, 'owner', true)).toBe(true);
});
