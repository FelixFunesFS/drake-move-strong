import { describe, expect, it } from 'vitest';
import { findActiveClassSession, resolveDefaultStaffMode, staffHomePath } from '../src/lib/staffMode';

describe('staffMode default resolution', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z');

  it('opens Coach mode when an owner-coach has a class starting within 30 minutes', () => {
    const res = resolveDefaultStaffMode({
      isAdmin: true,
      isCoach: true,
      sessions: [{ id: 'cls-1', start_time: '2026-12-03T12:20:00.000Z', status: 'scheduled' }],
      nowMs: now,
    });
    expect(res).toEqual({ mode: 'coach', activeClassId: 'cls-1' });
    expect(staffHomePath(res.mode, res.activeClassId)).toBe('/coach/classes?active=cls-1');
  });

  it('opens Coach mode when an owner-coach has a class currently in progress (started 45m ago)', () => {
    const res = resolveDefaultStaffMode({
      isAdmin: true,
      isCoach: true,
      sessions: [{ id: 'cls-2', start_time: '2026-12-03T11:15:00.000Z', status: 'scheduled' }],
      nowMs: now,
    });
    expect(res).toEqual({ mode: 'coach', activeClassId: 'cls-2' });
  });

  it('opens Owner mode when an owner-coach has no class in the [-60, +30] minute window', () => {
    const res = resolveDefaultStaffMode({
      isAdmin: true,
      isCoach: true,
      sessions: [{ id: 'cls-3', start_time: '2026-12-03T13:00:00.000Z', status: 'scheduled' }],
      nowMs: now,
    });
    expect(res).toEqual({ mode: 'owner', activeClassId: null });
    expect(staffHomePath(res.mode, res.activeClassId)).toBe('/admin/dashboard');
  });

  it('ignores cancelled classes when choosing the default mode', () => {
    const active = findActiveClassSession(
      [{ id: 'cls-x', start_time: '2026-12-03T12:10:00.000Z', status: 'cancelled' }],
      now,
    );
    expect(active).toBeNull();
  });

  it('always opens Coach mode for a coach-only account', () => {
    const res = resolveDefaultStaffMode({
      isAdmin: false,
      isCoach: true,
      sessions: [],
      nowMs: now,
    });
    expect(res).toEqual({ mode: 'coach', activeClassId: null });
  });
});