import { expect, test } from 'bun:test';
import { isMilestone, milestoneIsFresh, milestoneProgress, nextMilestone, weekStreak } from '../src/lib/milestones';

test('the 5th, 25th, 50th and 100th classes are milestones, then every further 50', () => {
  const marked = Array.from({ length: 260 }, (_, index) => index + 1).filter(isMilestone);
  expect(marked).toEqual([5, 25, 50, 100, 150, 200, 250]);
  expect(isMilestone(0)).toBe(false);
});

test('progress always points at the next milestone', () => {
  expect(nextMilestone(0)).toBe(5);
  expect(nextMilestone(5)).toBe(25);
  expect(nextMilestone(99)).toBe(100);
  expect(nextMilestone(100)).toBe(150);
  expect(milestoneProgress(12)).toEqual({ next: 25, remaining: 13, percent: 35 });
  expect(milestoneProgress(125)).toEqual({ next: 150, remaining: 25, percent: 50 });
});

test('a weekly streak counts back-to-back weeks and survives until a whole week is missed', () => {
  const weeks = ['2026-12-07', '2026-11-30', '2026-11-23', '2026-11-09'];
  expect(weekStreak(weeks, '2026-12-07')).toBe(3);
  // Nothing attended yet this week: last week's streak is still alive.
  expect(weekStreak(weeks.slice(1), '2026-12-07')).toBe(2);
  // A full week missed: the streak is over.
  expect(weekStreak(weeks.slice(1), '2026-12-14')).toBe(0);
  expect(weekStreak([], '2026-12-07')).toBe(0);
  expect(weekStreak(['2026-12-07', '2026-12-07'], '2026-12-07')).toBe(1);
});

test('a milestone is celebrated for seven days after the class that reached it', () => {
  const now = new Date('2026-12-09T15:00:00Z');
  expect(milestoneIsFresh(25, '2026-12-05T14:00:00Z', now)).toBe(true);
  expect(milestoneIsFresh(25, '2026-12-01T14:00:00Z', now)).toBe(false);
  expect(milestoneIsFresh(26, '2026-12-09T14:00:00Z', now)).toBe(false);
  expect(milestoneIsFresh(25, null, now)).toBe(false);
});
