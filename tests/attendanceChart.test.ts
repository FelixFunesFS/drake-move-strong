import { expect, test } from 'bun:test';
import { attendanceChartRows } from '../src/lib/attendanceChart';

const slot = { dimension: 'slot', label: 'Saturday 8 AM', sessions: 10, attended: 84, average: 8.4, studio: 70, zoom: 14, no_shows: 0, late_cancels: 0, first_day: '2026-10-01', last_day: '2026-12-05' };
test('Studio and Zoom use the same recorded-session count, not calendar days', () => {
  const [row] = attendanceChartRows([slot]);
  expect(row.studioAverage).toBe(7);
  expect(row.zoomAverage).toBe(1.4);
  expect(row.studioAverage + row.zoomAverage).toBe(row.average);
  expect(row.sessions).toBe(10);
});
test('missing sessions do not invent attendance or divide by zero', () => {
  expect(attendanceChartRows([{ ...slot, sessions: 0, studio: 0, zoom: 0 }])[0].studioAverage).toBe(0);
  expect(attendanceChartRows([])).toEqual([]);
});