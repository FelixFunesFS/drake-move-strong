import { describe, expect, test } from 'bun:test';
import { emailKindFor } from '../supabase/functions/_shared/emailDesign';
describe('email purpose and consent boundaries', () => {
  test('service notices remain system even with a promotional key', () => {
    expect(emailKindFor('promo.invoice', 'essential')).toBe('system');
  });
  test('class reminders remain service notices', () => {
    expect(emailKindFor('booking.reminder', 'reminder')).toBe('system');
  });
  test('post-class coaching uses personal correspondence', () => {
    expect(emailKindFor('intro.class1_followup', 'marketing')).toBe('personal');
  });
  test('promotions remain distinct from holiday editorial', () => {
    expect(emailKindFor('promo.monthly', 'marketing')).toBe('promotion');
    expect(emailKindFor('holiday.greeting', 'marketing')).toBe('editorial');
  });
  test('weekly schedules use the digest family', () => {
    expect(emailKindFor('schedule.weekly', 'marketing')).toBe('digest');
  });
});
