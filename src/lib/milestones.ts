/** Class-count milestones and weekly streaks. One definition for member screens and coach rosters, so they always agree. */

/** The class counts worth marking; past the last one, every further 50 counts. */
export const CLASS_MILESTONES = [5, 25, 50, 100] as const;
const LATER_STEP = 50;
const LAST = CLASS_MILESTONES[CLASS_MILESTONES.length - 1];

export const isMilestone = (classNumber: number) =>
  Number.isInteger(classNumber) && classNumber > 0
  && ((CLASS_MILESTONES as readonly number[]).includes(classNumber) || (classNumber > LAST && classNumber % LATER_STEP === 0));

/** The first milestone above this count. */
export const nextMilestone = (attended: number) =>
  CLASS_MILESTONES.find(mark => mark > attended) ?? (Math.floor(attended / LATER_STEP) + 1) * LATER_STEP;

/** How far along the member is between the milestone behind them and the one ahead. */
export function milestoneProgress(attended: number) {
  const next = nextMilestone(attended);
  const previous = [...CLASS_MILESTONES].reverse().find(mark => mark <= attended) ?? 0;
  const from = attended > LAST ? Math.floor(attended / LATER_STEP) * LATER_STEP : previous;
  return { next, remaining: next - attended, percent: Math.round(((attended - from) / (next - from)) * 100) };
}

const DAY = 86_400_000;
const weekTime = (key: string) => Date.parse(`${key}T00:00:00Z`);

/**
 * Consecutive studio weeks with at least one attended class. `weeks` are week-start dates (YYYY-MM-DD), newest first.
 * A streak stays alive through the current week: it only breaks once a whole week passes with no class.
 */
export function weekStreak(weeks: readonly string[], currentWeek: string) {
  const sorted = [...new Set(weeks)].filter(week => week <= currentWeek).sort().reverse();
  if (sorted.length === 0 || weekTime(currentWeek) - weekTime(sorted[0]) > 7 * DAY) return 0;
  let streak = 1;
  while (streak < sorted.length && weekTime(sorted[streak - 1]) - weekTime(sorted[streak]) === 7 * DAY) streak += 1;
  return streak;
}

/** A milestone is celebrated for a week after the class that reached it. */
export const milestoneIsFresh = (attended: number, lastAttendedAt: string | null, now: Date = new Date(), days = 7) =>
  isMilestone(attended) && Boolean(lastAttendedAt) && now.getTime() - Date.parse(lastAttendedAt as string) < days * DAY;

export const streakLabel = (weeks: number) => `${weeks} weeks in a row`;
