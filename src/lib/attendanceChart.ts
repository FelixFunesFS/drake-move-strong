import type { SnapshotSessionGroup } from './pulseSnapshot';

/** Channel bars share the database's combined recorded-session denominator. */
export function attendanceChartRows(rows: SnapshotSessionGroup[]) {
  return rows.map(row => ({
    ...row,
    studioAverage: row.sessions > 0 ? row.studio / row.sessions : 0,
    zoomAverage: row.sessions > 0 ? row.zoom / row.sessions : 0,
  }));
}