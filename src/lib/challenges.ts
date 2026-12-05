import { addDaysToKey } from '@/lib/studioTime';

/** Entries stay open this many days after a challenge's end date. Mirrors `ends_on + 3` in the challenge database functions. */
export const LOG_GRACE_DAYS = 3;
export const MILESTONES = [0.25, 0.5, 0.75, 1] as const;

export type ChallengeKind = 'swings' | 'ruck' | 'distance' | 'minutes' | 'reps' | 'custom';
export type ChallengeStatus = 'draft' | 'published' | 'archived';

export interface ChallengeMe {
  total: number;
  on_board: boolean;
  /** Studio date the member joined. */
  joined_on: string;
  completed_at: string | null;
  today_total: number;
  rank: number;
  finish_place: number | null;
}

export interface Challenge {
  id: string;
  title: string;
  tagline: string;
  description: string;
  kind: ChallengeKind;
  unit_one: string;
  unit_many: string;
  decimals: number;
  target: number;
  quick_add: number[];
  max_per_day: number;
  starts_on: string;
  ends_on: string;
  reward: string;
  show_board: boolean;
  status: ChallengeStatus;
  participants: number;
  finishers: number;
  studio_total: number;
  me: ChallengeMe | null;
}

export interface ChallengeOverview { eligible: boolean; today: string; challenges: Challenge[] }
export interface ChallengeEntry { id: string; amount: number; day: string; note: string | null; at: string }
export interface BoardRow { place: number; name: string; total: number; finished: boolean; me: boolean; hidden: boolean }
export interface ChallengeDetail {
  eligible: boolean;
  today: string;
  challenge: Challenge;
  entries: ChallengeEntry[];
  days: Record<string, number>;
  /** Null when the owner turned the board off or the viewer is not a member. */
  board: BoardRow[] | null;
}
export interface AdminChallenge extends Challenge { created_at: string; active_7d: number }
export interface ChallengeParticipant {
  user_id: string;
  name: string;
  email: string | null;
  total: number;
  joined_at: string;
  last_logged_at: string | null;
  completed_at: string | null;
  on_board: boolean;
  days_logged: number;
  entries: number;
}

type Dates = Pick<Challenge, 'starts_on' | 'ends_on'>;
type Counted = Pick<Challenge, 'unit_one' | 'unit_many' | 'decimals'>;

const utc = (key: string) => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
/** Whole days from one studio date to another (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string) => Math.round((utc(to) - utc(from)) / 86_400_000);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const roundTo = (value: number, decimals: number) => { const f = 10 ** decimals; return Math.round((value + Number.EPSILON) * f) / f; };
/** Rounds up, so following a "per day" number always reaches the goal. */
const ceilTo = (value: number, decimals: number) => { const f = 10 ** decimals; return Math.ceil(roundTo(value, decimals + 4) * f) / f; };

export const formatAmount = (value: number, decimals = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: decimals }).format(value);
export const unitLabel = (challenge: Counted, value: number) => (Number(value) === 1 ? challenge.unit_one : challenge.unit_many);
export const amountWithUnit = (challenge: Counted, value: number) => `${formatAmount(value, challenge.decimals)} ${unitLabel(challenge, value)}`;

/** Reads what a member typed ("1,250", "2.5"). Null when it is not an amount above zero. */
export function parseAmount(input: string, decimals: number): number | null {
  const cleaned = input.replace(/,/g, '').trim();
  if (!/^(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const value = roundTo(Number(cleaned), decimals);
  return Number.isFinite(value) && value > 0 ? value : null;
}

export type ChallengePhase = 'upcoming' | 'running' | 'grace' | 'closed';

/** `grace` is the short window after the end date when missed entries can still be added. */
export function challengePhase(challenge: Dates, today: string): ChallengePhase {
  if (today < challenge.starts_on) return 'upcoming';
  if (today <= challenge.ends_on) return 'running';
  return daysBetween(challenge.ends_on, today) <= LOG_GRACE_DAYS ? 'grace' : 'closed';
}

export const canJoinChallenge = (challenge: Dates & Pick<Challenge, 'status'>, today: string) =>
  challenge.status === 'published' && today <= challenge.ends_on;

/** The days a member may log for right now: from the start up to today, never past the end date. */
export function logWindow(challenge: Dates, today: string): { first: string; last: string } | null {
  const phase = challengePhase(challenge, today);
  if (phase === 'upcoming' || phase === 'closed') return null;
  return { first: challenge.starts_on, last: today < challenge.ends_on ? today : challenge.ends_on };
}

/** Why an entry would be refused, in the member's words; null when it is fine. The database enforces the same rules. */
export function logProblem(challenge: Dates & Counted & Pick<Challenge, 'max_per_day'>, today: string, day: string, amount: number | null, dayTotal: number): string | null {
  const window = logWindow(challenge, today);
  if (!window) return today < challenge.starts_on ? 'This challenge has not started yet.' : 'This challenge has closed.';
  if (day < window.first || day > window.last) return 'Pick a day inside the challenge, up to today.';
  if (amount === null || amount <= 0) return 'Enter an amount above zero.';
  if (roundTo(dayTotal + amount, 2) > challenge.max_per_day) {
    return `This challenge accepts up to ${amountWithUnit(challenge, challenge.max_per_day)} a day. Check the number.`;
  }
  return null;
}

export type PaceStatus = 'not-started' | 'ahead' | 'on-pace' | 'behind' | 'finished' | 'ended';

export interface ChallengePace {
  phase: ChallengePhase;
  totalDays: number;
  /** 1-based day of the challenge; 0 before it starts. */
  dayNumber: number;
  /** Days still open for logging, counting today. */
  daysLeft: number;
  /** Even daily share of the goal, from the start or from the day a late joiner signed up. */
  dailyTarget: number;
  total: number;
  remaining: number;
  /** What it takes each remaining day to finish on time; null when done or out of days. */
  perDayToFinish: number | null;
  percent: number;
  /** Where an even pace would be by tonight, as a share of the goal. */
  pacePercent: number;
  status: PaceStatus;
  aheadBy: number;
  toGoToday: number;
  behindBy: number;
}

export function challengePace(challenge: Dates & Pick<Challenge, 'target' | 'decimals'>, me: Pick<ChallengeMe, 'total' | 'joined_on'> | null, today: string): ChallengePace {
  const phase = challengePhase(challenge, today);
  const totalDays = daysBetween(challenge.starts_on, challenge.ends_on) + 1;
  const dayNumber = clamp(daysBetween(challenge.starts_on, today) + 1, 0, totalDays);
  const daysLeft = phase === 'running' ? daysBetween(today, challenge.ends_on) + 1 : phase === 'upcoming' ? totalDays : 0;

  // Someone who joins late is paced over the days they actually have, not marked behind on day one.
  const paceStart = me && me.joined_on > challenge.starts_on ? (me.joined_on > challenge.ends_on ? challenge.ends_on : me.joined_on) : challenge.starts_on;
  const span = daysBetween(paceStart, challenge.ends_on) + 1;
  const dailyTarget = challenge.target / span;
  const sincePaceStart = daysBetween(paceStart, today);
  const expectedBeforeToday = dailyTarget * clamp(sincePaceStart, 0, span);
  const expectedByTonight = dailyTarget * clamp(sincePaceStart + 1, 0, span);

  const total = me?.total ?? 0;
  const remaining = Math.max(0, roundTo(challenge.target - total, 2));
  const status: PaceStatus = total >= challenge.target ? 'finished'
    : phase === 'upcoming' ? 'not-started'
    : phase !== 'running' ? 'ended'
    : total >= expectedByTonight ? 'ahead'
    : total >= expectedBeforeToday ? 'on-pace' : 'behind';

  return {
    phase, totalDays, dayNumber, daysLeft,
    dailyTarget: ceilTo(dailyTarget, challenge.decimals),
    total, remaining,
    perDayToFinish: remaining > 0 && daysLeft > 0 ? ceilTo(remaining / daysLeft, challenge.decimals) : null,
    percent: clamp((total / challenge.target) * 100, 0, 100),
    pacePercent: clamp((expectedByTonight / challenge.target) * 100, 0, 100),
    status,
    aheadBy: Math.max(0, roundTo(total - expectedByTonight, challenge.decimals)),
    toGoToday: Math.max(0, ceilTo(expectedByTonight - total, challenge.decimals)),
    behindBy: Math.max(0, ceilTo(expectedBeforeToday - total, challenge.decimals)),
  };
}

/** One line a member can act on: never a number they have to work out themselves. */
export function paceSentence(challenge: Counted & Pick<Challenge, 'target'>, pace: ChallengePace): string {
  const amount = (value: number) => amountWithUnit(challenge, value);
  switch (pace.status) {
    case 'finished': return 'Goal reached';
    case 'not-started': return `${amount(pace.dailyTarget)} a day gets it done`;
    case 'ended': return `Ended at ${formatAmount(pace.total, challenge.decimals)} of ${amount(challenge.target)}`;
    case 'ahead': return pace.aheadBy > 0 ? `${amount(pace.aheadBy)} ahead of pace` : "On pace — today's share is done";
    case 'on-pace': return `On pace · ${amount(pace.toGoToday)} to go today`;
    case 'behind': return pace.perDayToFinish === null
      ? `${amount(pace.behindBy)} behind pace`
      : `${amount(pace.behindBy)} behind · ${amount(pace.perDayToFinish)} a day gets you there`;
  }
}

export const milestonesReached = (total: number, target: number) => MILESTONES.filter(mark => total >= target * mark);
/** The highest milestone an entry just crossed (0.25, 0.5, 0.75 or 1), or null. */
export function crossedMilestone(before: number, after: number, target: number): number | null {
  const crossed = MILESTONES.filter(mark => before < target * mark && after >= target * mark);
  return crossed.length ? crossed[crossed.length - 1] : null;
}

/* ───────────── Owner setup ───────────── */

export interface ChallengeDraft {
  title: string;
  tagline: string;
  description: string;
  kind: ChallengeKind;
  unit_one: string;
  unit_many: string;
  decimals: number;
  target: string;
  quick_add: string;
  max_per_day: string;
  starts_on: string;
  ends_on: string;
  reward: string;
  show_board: boolean;
}
export type ChallengeInput = Pick<Challenge, 'title' | 'tagline' | 'description' | 'kind' | 'unit_one' | 'unit_many' | 'decimals' | 'target' | 'quick_add' | 'max_per_day' | 'starts_on' | 'ends_on' | 'reward' | 'show_board'>;

interface Preset extends Omit<ChallengeDraft, 'starts_on' | 'ends_on'> { id: string; label: string; hint: string; days: number }

export const CHALLENGE_PRESETS: Preset[] = [
  {
    id: 'swings', label: 'Kettlebell swings', hint: '10,000 swings in 30 days', days: 30,
    title: '10,000 Swing Challenge', tagline: 'Ten thousand swings. Thirty days. One good rep at a time.',
    description: 'Swings count wherever you do them: in class, at home or on the road. Two-hand, one-hand and hand-to-hand all count. Break them up however you like and stop a set when your form does.',
    kind: 'swings', unit_one: 'swing', unit_many: 'swings', decimals: 0, target: '10000', quick_add: '50, 100, 250', max_per_day: '1500', reward: '', show_board: true,
  },
  {
    id: 'ruck', label: 'Ruck miles', hint: '100 miles in 30 days', days: 30,
    title: '100-Mile Ruck Challenge', tagline: 'Load the pack and cover 100 miles.',
    description: 'Any walk with a loaded pack counts. Choose a weight you can carry with good posture and build up gradually. Log the miles after each ruck.',
    kind: 'ruck', unit_one: 'mile', unit_many: 'miles', decimals: 1, target: '100', quick_add: '1, 3, 5', max_per_day: '30', reward: '', show_board: true,
  },
  {
    id: 'minutes', label: 'Mobility minutes', hint: '300 minutes in 30 days', days: 30,
    title: '300 Minutes of Mobility', tagline: 'Ten minutes a day keeps you moving well.',
    description: 'Any focused mobility work counts: resets, stretching, breathing or a follow-along video from the member library.',
    kind: 'minutes', unit_one: 'minute', unit_many: 'minutes', decimals: 0, target: '300', quick_add: '5, 10, 20', max_per_day: '120', reward: '', show_board: true,
  },
  {
    id: 'custom', label: 'Start from scratch', hint: 'Count anything you like', days: 30,
    title: '', tagline: '', description: '',
    kind: 'custom', unit_one: 'rep', unit_many: 'reps', decimals: 0, target: '1000', quick_add: '10, 25, 50', max_per_day: '300', reward: '', show_board: true,
  },
];

/** A new challenge starts on the first of next month unless the owner picks other dates. */
export function draftFromPreset(presetId: string, today: string): ChallengeDraft {
  const { id: _id, label: _label, hint: _hint, days, ...fields } = CHALLENGE_PRESETS.find(preset => preset.id === presetId) ?? CHALLENGE_PRESETS[CHALLENGE_PRESETS.length - 1];
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const starts_on = `${month === 12 ? year + 1 : year}-${String(month === 12 ? 1 : month + 1).padStart(2, '0')}-01`;
  return { ...fields, starts_on, ends_on: addDaysToKey(starts_on, days - 1) };
}

export const draftFromChallenge = (challenge: Challenge): ChallengeDraft => ({
  title: challenge.title, tagline: challenge.tagline, description: challenge.description, kind: challenge.kind,
  unit_one: challenge.unit_one, unit_many: challenge.unit_many, decimals: challenge.decimals,
  target: String(challenge.target), quick_add: challenge.quick_add.join(', '), max_per_day: String(challenge.max_per_day),
  starts_on: challenge.starts_on, ends_on: challenge.ends_on, reward: challenge.reward, show_board: challenge.show_board,
});

export type DraftErrors = Partial<Record<keyof ChallengeDraft, string>>;

/** Checks the owner's form against the same limits the database enforces and returns the values to save. */
export function validateChallengeDraft(draft: ChallengeDraft): { errors: DraftErrors; values: ChallengeInput | null } {
  const errors: DraftErrors = {};
  const title = draft.title.trim();
  const unit_one = draft.unit_one.trim().toLowerCase();
  const unit_many = draft.unit_many.trim().toLowerCase();
  const decimals = clamp(Math.trunc(Number(draft.decimals)) || 0, 0, 2);
  const target = parseAmount(draft.target, decimals);
  const maxPerDay = parseAmount(draft.max_per_day, decimals);
  const quickParts = draft.quick_add.split(/[\s,;]+/).filter(Boolean);
  const quick = quickParts.map(part => parseAmount(part, decimals));

  if (title.length < 3 || title.length > 80) errors.title = 'Give the challenge a name of 3 to 80 characters.';
  if (draft.tagline.trim().length > 140) errors.tagline = 'Keep the short line under 140 characters.';
  if (draft.description.trim().length > 2000) errors.description = 'Keep the description under 2,000 characters.';
  if (draft.reward.trim().length > 200) errors.reward = 'Keep the reward under 200 characters.';
  if (!unit_one || unit_one.length > 24) errors.unit_one = 'Say what one of them is called, such as "swing".';
  if (!unit_many || unit_many.length > 24) errors.unit_many = 'Say what several are called, such as "swings".';
  if (target === null || target > 10_000_000) errors.target = 'Enter the goal as a number above zero.';
  if (maxPerDay === null) errors.max_per_day = 'Enter the most a member can log in one day.';
  else if (target !== null && maxPerDay > target) errors.max_per_day = 'The daily limit cannot be more than the goal.';
  if (quick.length > 4) errors.quick_add = 'Use up to 4 quick-add amounts.';
  else if (quick.some(value => value === null)) errors.quick_add = 'Quick-add amounts are numbers above zero, separated by commas.';
  else if (maxPerDay !== null && quick.some(value => (value as number) > maxPerDay)) errors.quick_add = 'A quick-add amount cannot be more than the daily limit.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.starts_on)) errors.starts_on = 'Pick a start date.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.ends_on)) errors.ends_on = 'Pick an end date.';
  else if (!errors.starts_on && draft.ends_on < draft.starts_on) errors.ends_on = 'The end date is before the start date.';
  else if (!errors.starts_on && daysBetween(draft.starts_on, draft.ends_on) > 365) errors.ends_on = 'A challenge can run for up to a year.';

  if (Object.keys(errors).length) return { errors, values: null };
  return {
    errors,
    values: {
      title, tagline: draft.tagline.trim(), description: draft.description.trim(), kind: draft.kind, unit_one, unit_many, decimals,
      target: target as number, quick_add: [...new Set(quick as number[])].sort((a, b) => a - b), max_per_day: maxPerDay as number,
      starts_on: draft.starts_on, ends_on: draft.ends_on, reward: draft.reward.trim(), show_board: draft.show_board,
    },
  };
}

/** What the owner's list calls a challenge's state today. */
export function adminStateLabel(challenge: Dates & Pick<Challenge, 'status'>, today: string): 'Draft' | 'Archived' | 'Starts soon' | 'Running' | 'Final entries' | 'Ended' {
  if (challenge.status === 'draft') return 'Draft';
  if (challenge.status === 'archived') return 'Archived';
  const phase = challengePhase(challenge, today);
  return phase === 'upcoming' ? 'Starts soon' : phase === 'running' ? 'Running' : phase === 'grace' ? 'Final entries' : 'Ended';
}

/* ───────────── Display helpers ───────────── */

const dayFormat = (key: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...options }).format(new Date(utc(key)));
/** "Jan 1" for a studio date key. */
export const formatChallengeDay = (key: string) => dayFormat(key, { month: 'short', day: 'numeric' });
export const formatChallengeWeekday = (key: string) => dayFormat(key, { weekday: 'short', month: 'short', day: 'numeric' });
export const formatChallengeDates = (challenge: Dates) => `${formatChallengeDay(challenge.starts_on)} – ${formatChallengeDay(challenge.ends_on)}`;

/** The short status shown on a challenge: where it is in its run, or the member's result. */
export function phaseLabel(challenge: Dates, pace: ChallengePace): string {
  if (pace.status === 'finished') return 'Finished';
  switch (pace.phase) {
    case 'upcoming': return `Starts ${formatChallengeDay(challenge.starts_on)}`;
    case 'running': return `Day ${pace.dayNumber} of ${pace.totalDays}`;
    case 'grace': return `Final entries until ${formatChallengeDay(addDaysToKey(challenge.ends_on, LOG_GRACE_DAYS))}`;
    case 'closed': return `Ended ${formatChallengeDay(challenge.ends_on)}`;
  }
}

/** Days in a row with an entry, counting back from today (or from yesterday when today is still empty). */
export function challengeStreak(days: Record<string, number>, today: string, startsOn: string): number {
  let cursor = (days[today] ?? 0) > 0 ? today : addDaysToKey(today, -1);
  let streak = 0;
  while (cursor >= startsOn && (days[cursor] ?? 0) > 0) { streak += 1; cursor = addDaysToKey(cursor, -1); }
  return streak;
}

/** How a member appears on the studio board: first name and last initial. */
export const boardName = (firstName?: string | null, lastName?: string | null) =>
  `${firstName?.trim() || 'Member'}${lastName?.trim() ? ` ${lastName.trim()[0].toUpperCase()}.` : ''}`;
