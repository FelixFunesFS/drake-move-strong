import { describe, it, expect } from 'vitest';
import { nextPublishDate } from '../supabase/functions/editorial-approval/schedule';

describe('approved editions go live the next Thursday', () => {
  it('Tuesday approval → that Thursday', () => expect(nextPublishDate(new Date('2026-12-08T15:00:00Z'))).toBe('2026-12-10'));
  it('Thursday approval → the following Thursday', () => expect(nextPublishDate(new Date('2026-12-10T15:00:00Z'))).toBe('2026-12-17'));
  it('uses the studio date, not UTC (Wed 11pm Eastern is still Wednesday)', () => expect(nextPublishDate(new Date('2026-12-10T04:00:00Z'))).toBe('2026-12-10'));
});
