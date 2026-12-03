import { expect, test } from 'bun:test';
import { buildClassIcs } from '../src/lib/classCalendar';
import { addDaysToKey, studioDateKey, studioTimeKey, studioToUtc } from '../src/lib/studioTime';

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

test('calendar invite carries the class time, studio address and a 2-hour reminder', () => {
  const ics = buildClassIcs({ uid: 'booking-1', title: 'KB Strong, Drake Fitness', start: '2026-12-05T15:00:00Z', end: '2026-12-05T16:00:00Z', location: '95 Tall Oak Ave, Suite 102, Charleston, SC 29407' }, new Date('2026-12-01T00:00:00Z'));
  expect(ics).toContain('DTSTART:20261205T150000Z');
  expect(ics).toContain('DTEND:20261205T160000Z');
  expect(ics).toContain('LOCATION:95 Tall Oak Ave\\, Suite 102\\, Charleston\\, SC 29407');
  expect(ics).toContain('TRIGGER:-PT2H');
  expect(ics).toContain('UID:booking-1@drake.fitness');
});
