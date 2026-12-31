import { describe, expect, test } from 'bun:test';
import { alertRecipients, paymentFailureAction } from '../supabase/functions/_shared/alertPolicy';

const ops = { alert_email: 'team@example.com', owner_digest_email: 'owner@example.com' };
const orphan = 'insert or update on table "memberships" violates foreign key constraint "memberships_user_id_fkey"';

describe('alert policy', () => {
  test('technical failures never reach the owner, before or after launch', () => {
    expect(alertRecipients('technical', ops, true)).toEqual(['team@example.com']);
    expect(alertRecipients('technical', ops, false)).toEqual(['team@example.com']);
  });
  test('member requests reach the owner only once live', () => {
    expect(alertRecipients('member_request', ops, true)).toEqual(['team@example.com']);
    expect(alertRecipients('member_request', ops, false)).toEqual(['team@example.com', 'owner@example.com']);
  });
  test('test payments never send an alert; live ones always do', () => {
    expect(paymentFailureAction('sandbox', orphan)).toBe('ignore');
    expect(paymentFailureAction('sandbox', 'timeout')).toBe('retry_quietly');
    expect(paymentFailureAction('live', orphan)).toBe('alert');
    expect(paymentFailureAction('live', 'timeout')).toBe('alert');
  });
});
