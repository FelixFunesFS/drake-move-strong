import { describe, expect, test } from 'bun:test';
import { DEFAULT_SNAPSHOT_PERIOD, parseSnapshotCsv, snapshotPassKind, snapshotMonthlySeries, snapshotPeriodStart } from '../src/lib/pulseSnapshot';
describe('isolated PunchPass reporting', () => {
  test('defaults to the Monday-start week through the snapshot, not device today', () => {
    expect(DEFAULT_SNAPSHOT_PERIOD).toBe('week');
    expect(snapshotPeriodStart('2026-12-09', DEFAULT_SNAPSHOT_PERIOD)).toBe('2026-12-07');
    expect(snapshotPeriodStart('2026-12-13', 'week')).toBe('2026-12-07');
    expect(snapshotPeriodStart('2026-12-14', 'week')).toBe('2026-12-14');
  });
  test('month and trailing twelve months use calendar boundaries', () => {
    expect(snapshotPeriodStart('2026-12-09', 'month')).toBe('2026-12-01');
    expect(snapshotPeriodStart('2026-12-09', '12m')).toBe('2026-01-01');
    expect(snapshotPeriodStart('2026-03-09', '12m')).toBe('2025-04-01');
  });
  test('90-day and 28-day windows include the snapshot day', () => {
    expect(snapshotPeriodStart('2026-12-09', '90')).toBe('2026-09-11');
    expect(snapshotPeriodStart('2026-12-09', '28')).toBe('2026-11-12');
  });
  test('year and archive remain explicit period choices', () => {
    expect(snapshotPeriodStart('2026-12-09', 'year')).toBe('2026-01-01');
    expect(snapshotPeriodStart('2026-12-09', 'all')).toBe('1950-01-01');
  });
  test('twelve-month chart preserves database counts and includes empty months', () => {
    const rows = snapshotMonthlySeries([{ month: '2026-12', attended: 67, people: 12 }], '2026-12-09', '12m');
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({ month: '2026-01', attended: 0, people: 0 });
    expect(rows[11]).toEqual({ month: '2026-12', attended: 67, people: 12 });
  });
  test('attendance includes people without email and preserves no-show flags', () => {
    const rows = parseSnapshotCsv('attendance', 'AttendanceID,CustomerID,Class Date,No Show,Late Cancel\n1,10,2026-12-09,False,True\n2,11,2026-12-09,True,False');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ customer_id: '10', email: '', no_show: false, late_cancel: true });
  });
  test('remaining value dollars never become punch counts', () => {
    const rows = parseSnapshotCsv('passes', 'Customer Email,Pass ID,Pass,Punches Left,Expires On,Remaining Value\na@example.com,1,10-pack,7,2027-01-01,$99');
    expect(rows[0]).toMatchObject({ punches: 7, kind: 'Class pack' });
    expect(rows[0]).not.toHaveProperty('price');
  });
  test('unpaid memberships stay visible without activating a plan or inferring prices', () => {
    const rows = parseSnapshotCsv('memberships', 'Customer ID,Membership,Current Period Ends,Status\n1,GOLD MEMBERSHIP 2025,2026-12-11,Latest Pass UNPAID');
    expect(rows[0]).toMatchObject({ status: 'Latest Pass UNPAID', renews: '2026-12-11' });
    expect(rows[0]).not.toHaveProperty('price');
    expect(rows[0]).not.toHaveProperty('plan_id');
  });
  test('legacy three-class offers remain labeled from the source, not rewritten as two-class intros', () => {
    expect(snapshotPassKind('3-Class Intro Experience')).toBe('Legacy intro');
    expect(snapshotPassKind('12-Month Up Front VIP Membership')).toBe('Prepaid annual');
  });
  test('duplicate attendance source IDs are refused instead of double-counted', () => {
    expect(() => parseSnapshotCsv('attendance', 'AttendanceID,CustomerID,Class Date,No Show,Late Cancel\n1,10,2026-12-09,False,False\n1,10,2026-12-09,False,False')).toThrow('duplicate');
  });
});