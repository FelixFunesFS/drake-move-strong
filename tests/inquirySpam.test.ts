import { expect, test } from 'bun:test';
import { classifyInquiry, MIN_FILL_MS } from '../supabase/functions/_shared/inquirySpam';

const genuine = "Hi how are you I'm interested in calisthenics and would love to train once or 2 a week for that do you have a trainer";

test('a real class inquiry reaches the owner', () => {
  expect(classifyInquiry({ message: genuine, firstName: 'Sasha', elapsedMs: 45000 })).toEqual({ spam: false, reasons: [] });
  expect(classifyInquiry({ message: 'I have knee pain. Are your Saturday classes ok for beginners? What does a membership cost?' }).spam).toBe(false);
});
test('a message sent faster than a person can type is quarantined', () => {
  expect(classifyInquiry({ message: genuine, elapsedMs: MIN_FILL_MS - 1 }).reasons).toEqual(['submitted_too_fast']);
  expect(classifyInquiry({ message: genuine, elapsedMs: MIN_FILL_MS }).spam).toBe(false);
});
test('links are quarantined', () => {
  expect(classifyInquiry({ message: 'Try it here: https://adriana-systems.com/en/drakefitness' }).reasons).toContain('contains_link');
  expect(classifyInquiry({ message: 'see example.com/offer today' }).reasons).toContain('contains_link');
});
test('sales pitches and cold-outreach opt-out lines are quarantined', () => {
  expect(classifyInquiry({ message: 'Would you be open to seeing how working capital could help you take on bigger jobs?' }).reasons).toContain('sales_pitch');
  expect(classifyInquiry({ message: 'We are members of the reviews expert team. We can offer reviews from local guides.' }).reasons).toContain('sales_pitch');
  expect(classifyInquiry({ message: 'A short reply with Unsubscribe or Stop is enough.' }).reasons).toContain('outreach_opt_out');
});
