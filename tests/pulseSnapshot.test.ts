import { describe, expect, test } from 'bun:test';
import { parseSnapshotCsv, snapshotPassKind } from '../src/lib/pulseSnapshot';
describe('isolated PunchPass reporting', () => {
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