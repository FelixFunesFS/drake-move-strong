import { expect, test } from 'bun:test';
import { ownerRecipients, inquiryVars, isOwnerInquiry } from '../supabase/functions/_shared/ownerInquiry';
import { renderEmail } from '../supabase/functions/_shared/messageRenderer';
import { handledStatus, excludedEnquiry } from '../src/lib/enquiryStatus';

test('owner recipients default to David and never use a visitor address', () => {
  expect(ownerRecipients({})).toEqual({ to: 'david@drake.fitness', cc: undefined });
  expect(ownerRecipients({ lead_alert_email: 'david@drake.fitness', lead_alert_cc: 'ddrake311@gmail.com' })).toEqual({ to: 'david@drake.fitness', cc: ['ddrake311@gmail.com'] });
  expect(() => ownerRecipients({ lead_alert_email: 'invalid' })).toThrow();
});
test('copied owner address is not duplicated', () => {
  expect(ownerRecipients({ lead_alert_email: 'david@drake.fitness', lead_alert_cc: 'DAVID@drake.fitness' }).cc).toBeUndefined();
});
test('only inquiry events use the owner routing', () => {
  expect(isOwnerInquiry({ event_type: 'owner.inquiry', entity_type: 'leads' })).toBe(true);
  expect(isOwnerInquiry({ event_type: 'booking.confirmed', entity_type: 'leads' })).toBe(false);
  expect(isOwnerInquiry({ event_type: 'owner.inquiry', entity_type: 'profiles' })).toBe(false);
});
test('inquiry text is escaped and timestamps use Charleston time', () => {
  const vars = inquiryVars({ id: 'test', first_name: 'Alex', last_name: 'Test', message: '<script>alert(1)</script>', created_at: '2026-12-10T01:00:00Z', status: 'new' }, 'website');
  expect(vars.submitted_at).toContain('Dec 9, 2026');
  const result = renderEmail({ key: 'owner.inquiry', category: 'essential', subject: 'Inquiry', heading: 'Inquiry', body: '{{inquiry_message}}', cta_label: null, cta_path: null, sms_body: null }, vars);
  expect(result.html).toContain('&lt;script&gt;');
  expect(result.html).not.toContain('<script>');
});
test('excluded dispositions do not imply a client was contacted', () => {
  expect(excludedEnquiry('spam')).toBe(true);
  expect(excludedEnquiry('test')).toBe(true);
  expect(excludedEnquiry('new')).toBe(false);
  expect(handledStatus('website')).toBe('handled');
  expect(handledStatus('chat')).toBe('contacted');
});