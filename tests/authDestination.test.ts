import { describe, expect, it } from 'vitest';
import { portalAccess, safeAuthDestination } from '../src/lib/authDestination';

describe('phone remote sign-in', () => {
  it('keeps the exact remote destination, query and fragment', () => {
    expect(safeAuthDestination('/coach/remote/session-123?source=qr#controls')).toBe('/coach/remote/session-123?source=qr#controls');
  });
  it('rejects external redirects and sign-in loops', () => {
    for (const path of ['https://evil.test', '//evil.test', '/\\evil.test', '/auth?next=/coach', '/auth/callback', '/coach\n/remote']) expect(safeAuthDestination(path)).toBeNull();
  });
  it('holds the guard while the signed-in coach role is loading', () => {
    expect(portalAccess(true, true, null, ['coach', 'admin'])).toBe('wait');
    expect(portalAccess(false, true, 'coach', ['coach', 'admin'])).toBe('allowed');
  });
  it('never gives members or front desk access to the remote', () => {
    expect(portalAccess(false, true, 'member', ['coach', 'admin'])).toBe('denied');
    expect(portalAccess(false, true, 'front_desk', ['coach', 'admin'])).toBe('denied');
    expect(portalAccess(false, false, null, ['coach', 'admin'])).toBe('sign-in');
  });
});