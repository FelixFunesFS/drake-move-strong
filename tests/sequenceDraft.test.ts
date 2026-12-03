import { describe, expect, test } from 'bun:test';
import { contentProblem, delayHours, describeDelay, emptyStep, sequenceProblem, stepProblem, toStepPayload, type StepDraft } from '../src/lib/sequenceDraft';

const email = (patch: Partial<StepDraft> = {}): StepDraft => ({ ...emptyStep(), subject: 'Come back in', heading: 'We saved your spot', body: 'Hi {{first_name}}, book your next class.', ...patch });

describe('custom email sequences', () => {
  test('a delay in days is stored in hours and must be a whole number', () => {
    expect(delayHours({ delay: '3', unit: 'days' })).toBe(72);
    expect(delayHours({ delay: '6', unit: 'hours' })).toBe(6);
    expect(delayHours({ delay: '1.5', unit: 'days' })).toBeNaN();
    expect(delayHours({ delay: '', unit: 'hours' })).toBeNaN();
  });

  test('a sequence needs a name and between 1 and 8 emails', () => {
    expect(sequenceProblem('Spring challenge', [email()])).toBeNull();
    expect(sequenceProblem('ab', [email()])).toContain('name');
    expect(sequenceProblem('Spring challenge', [])).toContain('1 to 8 emails');
    const nine = Array.from({ length: 9 }, (_, index) => email({ delay: String(index), unit: 'days' }));
    expect(sequenceProblem('Spring challenge', nine)).toContain('1 to 8 emails');
    expect(sequenceProblem('Spring challenge', nine.slice(0, 8))).toBeNull();
  });

  test('each email must be sent later than the one before it, and within 180 days', () => {
    expect(sequenceProblem('Spring challenge', [email(), email({ delay: '0' })])).toBe('Email 2 must be sent later than the email before it.');
    expect(sequenceProblem('Spring challenge', [email({ delay: '2', unit: 'days' }), email({ delay: '47', unit: 'hours' })])).toContain('Email 2 must be sent later');
    expect(sequenceProblem('Spring challenge', [email({ delay: '2', unit: 'days' }), email({ delay: '49', unit: 'hours' })])).toBeNull();
    expect(stepProblem(email({ delay: '181', unit: 'days' }), 1, null)).toContain('up to 180 days');
    expect(stepProblem(email({ delay: '180', unit: 'days' }), 1, null)).toBeNull();
  });

  test('an email needs a subject, a heading and a message', () => {
    expect(stepProblem(email({ subject: ' a ' }), 1, null)).toContain('subject');
    expect(stepProblem(email({ heading: '' }), 1, null)).toContain('heading');
    expect(stepProblem(email({ body: 'Too short', delay: '1', unit: 'days' }), 2, 0)).toContain('Email 2 needs 10 to 4,000 characters');
  });

  test('a button needs both a label and a page, and is left out when neither is set', () => {
    expect(stepProblem(email({ ctaLabel: 'Book a class' }), 1, null)).toContain('both a label and a page');
    expect(stepProblem(email({ ctaPath: '/member/bookings' }), 1, null)).toContain('both a label and a page');
    expect(toStepPayload(email())).toMatchObject({ delay_hours: 0, cta_label: null, cta_path: null });
    expect(toStepPayload(email({ delay: '2', unit: 'days', ctaLabel: ' Book a class ', ctaPath: '/member/bookings', subject: ' Come back in ' })))
      .toEqual({ delay_hours: 48, subject: 'Come back in', heading: 'We saved your spot', body: 'Hi {{first_name}}, book your next class.', cta_label: 'Book a class', cta_path: '/member/bookings' });
  });

  test('an email can be previewed as soon as its wording is complete, whatever its timing', () => {
    expect(contentProblem(email({ delay: '', unit: 'days' }), 'This email')).toBeNull();
    expect(contentProblem(email({ body: 'Hi' }), 'This email')).toBe('This email needs 10 to 4,000 characters of text.');
    expect(contentProblem(email({ ctaLabel: 'Book a class' }), 'This email')).toContain('both a label and a page');
  });

  test('delays read as plain timing', () => {
    expect(describeDelay(0)).toBe('Right away');
    expect(describeDelay(6)).toBe('After 6 h');
    expect(describeDelay(72)).toBe('Day 3');
  });
});
