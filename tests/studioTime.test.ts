import { expect, test } from 'bun:test';
import { buildClassIcs } from '../src/lib/classCalendar';
import { addDaysToKey, classMoment, formatClassStart, formatStudioDate, formatStudioDateTime, studioDateKey, studioTimeKey, startsIn, studioToUtc, studioToday, studioWeekStart } from '../src/lib/studioTime';

test('studio wall-clock times convert to the right instant in winter and summer', () => {
  expect(studioToUtc('2026-12-05', '10:00').toISOString()).toBe('2026-12-05T15:00:00.000Z');
  expect(studioToUtc('2026-07-04', '10:00').toISOString()).toBe('2026-07-04T14:00:00.000Z');
  expect(studioToUtc('2027-03-14', '08:00').toISOString()).toBe('2027-03-14T12:00:00.000Z');
});

test('class dates and times are read in Eastern time, not the device time zone', () => {
  expect(studioDateKey('2026-12-06T02:30:00Z')).toBe('2026-12-05');
  expect(studioTimeKey('2026-12-06T02:30:00Z')).toBe('21:30');
  expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01');
});

test('a booked class shows its studio start time on a device in another time zone', () => {
  const deviceZone = process.env.TZ;
  process.env.TZ = 'America/Los_Angeles';
  try {
    // 8:00 AM Eastern on Monday; a Pacific phone would otherwise show 5:00 AM.
    expect(formatClassStart('2026-12-07T13:00:00Z')).toBe('Mon, Dec 7 · 8:00 AM');
    // 9:30 PM Eastern on Saturday is already Sunday in UTC.
    expect(formatClassStart('2026-12-06T02:30:00Z')).toBe('Sat, Dec 5 · 9:30 PM');
  } finally {
    if (deviceZone === undefined) delete process.env.TZ; else process.env.TZ = deviceZone;
  }
});

test('calendar invite carries the class time, studio address and a 2-hour reminder', () => {
  const ics = buildClassIcs({ uid: 'booking-1', title: 'KB Strong, Drake Fitness', start: '2026-12-05T15:00:00Z', end: '2026-12-05T16:00:00Z', location: '95 Tall Oak Ave, Suite 102, Charleston, SC 29407' }, new Date('2026-12-01T00:00:00Z'));
  expect(ics).toContain('DTSTART:20261205T150000Z');
  expect(ics).toContain('DTEND:20261205T160000Z');
  expect(ics).toContain('LOCATION:95 Tall Oak Ave\\, Suite 102\\, Charleston\\, SC 29407');
  expect(ics).toContain('TRIGGER:-PT2H');
  expect(ics).toContain('UID:booking-1@drake.fitness');
});

test('the schedule calendar takes "today" from the studio, and signatures name the studio time zone', () => {
  // 10:30 PM Thursday in Charleston is already Friday in UTC (and in most of the world).
  const lateThursday = studioToday('2026-12-04T03:30:00Z');
  expect([lateThursday.getFullYear(), lateThursday.getMonth(), lateThursday.getDate()]).toEqual([2026, 11, 3]);
  expect([lateThursday.getHours(), lateThursday.getMinutes()]).toEqual([0, 0]);
  expect(formatStudioDateTime('2026-12-03T18:05:00Z')).toBe('Dec 3, 2026, 1:05 PM EST');
  expect(formatStudioDateTime('2026-07-04T14:00:00Z')).toBe('Jul 4, 2026, 10:00 AM EDT');
});

test('a class is "today" by the studio calendar, with a plain countdown to its start', () => {
  // 9:00 AM class in Charleston on Wednesday Dec 9.
  const start = '2026-12-09T14:00:00Z';
  const end = '2026-12-09T15:00:00Z';
  expect(classMoment(start, end, '2026-12-09T11:50:00Z')).toBe('today');
  expect(classMoment(start, end, '2026-12-09T14:30:00Z')).toBe('now');
  // 10:30 PM Tuesday in Charleston is already Wednesday in UTC, but the class is still tomorrow.
  expect(classMoment(start, end, '2026-12-09T03:30:00Z')).toBe('tomorrow');
  expect(classMoment(start, end, '2026-12-06T14:00:00Z')).toBe('later');
  expect(startsIn(start, '2026-12-09T11:50:00Z')).toBe('2 h 10 min');
  expect(startsIn(start, '2026-12-09T13:15:00Z')).toBe('45 min');
  expect(startsIn(start, '2026-12-09T12:00:00Z')).toBe('2 h');
});

test('a date without a time keeps its calendar day, and the studio week starts on Monday', () => {
  expect(formatStudioDate('2026-12-01')).toBe('Dec 1, 2026');
  expect(formatStudioDate('2026-12-01T00:00:00+00:00', { weekday: 'long', month: 'short', day: 'numeric' })).toBe('Tuesday, Dec 1');
  expect(studioWeekStart('2026-12-09')).toBe('2026-12-07');
  expect(studioWeekStart('2026-12-13')).toBe('2026-12-07');
  expect(studioWeekStart('2026-12-07')).toBe('2026-12-07');
});
