/** Studio wall-clock helpers. Every class time is shown in Eastern Time, whatever the device is set to. */
export const STUDIO_TZ = 'America/New_York';
export const STUDIO_ADDRESS = '95 Tall Oak Ave, Suite 102, Charleston, SC 29407';

type DateInput = string | number | Date;

function wallClock(value: DateInput) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: STUDIO_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const map = Object.fromEntries(formatter.formatToParts(new Date(value)).map(part => [part.type, part.value]));
  return { date: `${map.year}-${map.month}-${map.day}`, time: `${map.hour}:${map.minute}` };
}

/** yyyy-MM-dd of the instant in studio time. */
export const studioDateKey = (value: DateInput) => wallClock(value).date;
/** HH:mm (24h) of the instant in studio time. */
export const studioTimeKey = (value: DateInput) => wallClock(value).time;

/** Converts a studio wall-clock date and time to the matching instant, across daylight-saving changes. */
export function studioToUtc(dateKey: string, time: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const target = Date.UTC(year, month - 1, day, hour, minute);
  let guess = target;
  for (let pass = 0; pass < 3; pass++) {
    const shown = wallClock(guess);
    const [sy, sm, sd] = shown.date.split('-').map(Number);
    const [sh, smin] = shown.time.split(':').map(Number);
    guess += target - Date.UTC(sy, sm - 1, sd, sh, smin);
  }
  return new Date(guess);
}

export function addDaysToKey(dateKey: string, days: number) {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export const formatStudio = (value: DateInput, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-US', { timeZone: STUDIO_TZ, ...options }).format(new Date(value));
export const formatClassDay = (value: DateInput) => formatStudio(value, { weekday: 'short', month: 'short', day: 'numeric' });
export const formatClassDayLong = (value: DateInput) => formatStudio(value, { weekday: 'long', month: 'long', day: 'numeric' });
export const formatClassTime = (value: DateInput) => formatStudio(value, { hour: 'numeric', minute: '2-digit' });
/** "Mon, Dec 7 · 8:00 AM": a class start in studio time, whatever the device's time zone. */
export const formatClassStart = (value: DateInput) => `${formatClassDay(value)} · ${formatClassTime(value)}`;
/** "Dec 3, 2026, 1:05 PM EST": a recorded moment (a signature, a payment) in studio time, with the zone named. */
export const formatStudioDateTime = (value: DateInput) => formatStudio(value, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
/** The studio's calendar day as a local-midnight Date, for calendars built with date-fns day maths. */
export function studioToday(now: DateInput = new Date()): Date {
  const [year, month, day] = studioDateKey(now).split('-').map(Number);
  return new Date(year, month - 1, day);
}
export const formatClassRange = (start: DateInput, end: DateInput) =>
  `${formatClassDay(start)} · ${formatClassTime(start)} – ${formatStudio(end, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })}`;

/** Formats a calendar date with no time (a plan start date, a workout day) without shifting it across time zones. */
export const formatStudioDate = (dateKey: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) =>
  formatStudio(`${dateKey.slice(0, 10)}T12:00:00Z`, options);
/** Monday of the studio week containing this date key. */
export function studioWeekStart(dateKey: string) {
  const weekday = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  return addDaysToKey(dateKey, -((weekday + 6) % 7));
}

/** Where a class sits relative to now, by studio day: in progress, later today, tomorrow or further out. */
export type ClassMoment = 'now' | 'today' | 'tomorrow' | 'later';
export function classMoment(start: DateInput, end: DateInput, now: DateInput = new Date()): ClassMoment {
  const at = new Date(now).getTime();
  if (new Date(start).getTime() <= at && at < new Date(end).getTime()) return 'now';
  const today = studioDateKey(now);
  const day = studioDateKey(start);
  return day === today ? 'today' : day === addDaysToKey(today, 1) ? 'tomorrow' : 'later';
}
/** "45 min" or "2 h 10 min" until a class starts. */
export function startsIn(start: DateInput, now: DateInput = new Date()) {
  const minutes = Math.max(0, Math.round((new Date(start).getTime() - new Date(now).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest ? `${Math.floor(minutes / 60)} h ${rest} min` : `${minutes / 60} h`;
}
