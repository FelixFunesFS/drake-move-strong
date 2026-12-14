import { describe, expect, it } from 'vitest';
import { canSendMessage, smsFrequencyCapReached } from '../../supabase/functions/_shared/messagingPolicy';

const noon = new Date('2026-12-14T17:00:00Z');
const prefs = { sms_opt_in: true };

describe('text message cadence', () => {
  it('never sends marketing texts', () => {
    expect(canSendMessage({ channel: 'sms', category: 'marketing', preferences: prefs, smsSendingEnabled: true, recipient: '+18435550100', now: noon }).allowed).toBe(false);
  });
  it('allows one non-essential text per week', () => {
    expect(smsFrequencyCapReached('reminder', 0)).toBe(false);
    expect(smsFrequencyCapReached('reminder', 1)).toBe(true);
  });
  it('never caps essential texts such as waitlist spots', () => {
    expect(smsFrequencyCapReached('essential', 5)).toBe(false);
  });
});
