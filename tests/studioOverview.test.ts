import { describe, expect, test } from 'bun:test';
import { studioOverviewMode } from '../src/lib/studioOverview';

describe('owner overview reporting authority', () => {
  test('uses the verified PunchPass baseline independently of app billing counts', () => {
    expect(studioOverviewMode({ source: 'punchpass', available: true, as_of: '2026-12-09', current: { memberships: 20, unpaid: 1, packs: 19, intros: 27, prepaid: 3, specials: 0 } })).toBe('snapshot');
  });
  test('switches only when the database explicitly selects native authority', () => {
    expect(studioOverviewMode({ source: 'app' })).toBe('app');
  });
  test('missing exports are unavailable rather than zero members', () => {
    expect(studioOverviewMode({ source: 'punchpass', available: false })).toBe('unavailable');
  });
  test('older cached responses are unavailable rather than native figures', () => {
    expect(studioOverviewMode()).toBe('unavailable');
  });
});