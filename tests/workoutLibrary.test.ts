import { expect, test } from 'bun:test';
import { runsSession } from '../src/lib/sessionStaff';
import { groupByClassType, hasFilters, matchesFilters, type LibraryFilters } from '../src/lib/workoutLibrary';

const none: LibraryFilters = { term: '', focus: 'all', level: 'all', classType: 'all', length: 'all' };
const swings = { name: 'KB Strong: Swings & Get-ups', description: 'Hinge power and get-up practice', classType: 'KB Strong™', focus: 'strength', level: 'intermediate', minutes: 45 } as const;
const reset = { name: 'Mobility Reset', description: null, classType: null, focus: 'mobility', level: 'all_levels', minutes: null } as const;

test('library filters combine search, focus, level, class type and length', () => {
  expect(hasFilters(none)).toBe(false);
  expect(hasFilters({ ...none, term: '  ' })).toBe(false);
  expect(hasFilters({ ...none, length: 'short' })).toBe(true);
  expect(matchesFilters(swings, none)).toBe(true);
  expect(matchesFilters(swings, { ...none, term: 'get-up' })).toBe(true);
  expect(matchesFilters(swings, { ...none, term: 'kb strong' })).toBe(true);
  expect(matchesFilters(swings, { ...none, term: 'crawl' })).toBe(false);
  expect(matchesFilters(swings, { ...none, focus: 'mobility' })).toBe(false);
  expect(matchesFilters(swings, { ...none, level: 'intermediate', classType: 'KB Strong™' })).toBe(true);
  expect(matchesFilters(reset, { ...none, classType: 'KB Strong™' })).toBe(false);
});

test('length filter uses 30 / 45 / 60 minute bounds and leaves out workouts without a length', () => {
  const at = (minutes: number | null) => ({ ...swings, minutes });
  expect(matchesFilters(at(30), { ...none, length: 'short' })).toBe(true);
  expect(matchesFilters(at(31), { ...none, length: 'short' })).toBe(false);
  expect(matchesFilters(at(31), { ...none, length: 'medium' })).toBe(true);
  expect(matchesFilters(at(45), { ...none, length: 'medium' })).toBe(true);
  expect(matchesFilters(at(46), { ...none, length: 'long' })).toBe(true);
  expect(matchesFilters(at(60), { ...none, length: 'long' })).toBe(true);
  expect(matchesFilters(at(61), { ...none, length: 'extended' })).toBe(true);
  expect(matchesFilters(at(null), { ...none, length: 'short' })).toBe(false);
  expect(matchesFilters(at(null), none)).toBe(true);
});

test('studio library groups into one collection per class type, untagged workouts last', () => {
  const groups = groupByClassType([reset, swings, { ...swings, name: 'Second' }, { ...reset, classType: 'Foundation Flow™' }]);
  expect(groups.map(group => [group.label, group.items.length])).toEqual([['Foundation Flow™', 1], ['KB Strong™', 2], ['Any class', 1]]);
});

test('a session belongs to its substitute, to the recurring class coach, and to admins', () => {
  const session = { coach_id: 'sub', classes: { coach_id: 'regular' } };
  expect(runsSession(session, 'sub', false)).toBe(true);
  expect(runsSession(session, 'regular', false)).toBe(true);
  expect(runsSession(session, 'someone-else', false)).toBe(false);
  expect(runsSession(session, undefined, false)).toBe(false);
  expect(runsSession({ coach_id: null, classes: { coach_id: null } }, undefined, false)).toBe(false);
  expect(runsSession(session, 'owner', true)).toBe(true);
});
