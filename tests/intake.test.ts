import { expect, test } from 'bun:test';
import { INTAKE_SCHEMA, type IntakeAnswers } from '../supabase/functions/_shared/intakeSchema';
import { validateIntakeAnswers, intakeHighlights } from '../supabase/functions/_shared/intakeValidation';

export function completeIntake(): IntakeAnswers {
  const answers: IntakeAnswers = {};
  for (const field of INTAKE_SCHEMA.flatMap(step => step.fields)) {
    if (field.t === 'legal' || field.t === 'group') continue;
    answers[field.k] = field.t === 'ack' ? (field.req ? 'Yes' : '') : field.t === 'sig' ? 'data:image/png;base64,aGVsbG8=' : field.t === 'checks' ? [] : field.t === 'yn' ? 'No' : field.t === 'scale' ? '5' : field.o?.[0] || 'Test answer';
  }
  return { ...answers, name: 'Intake Verification Client', sex: 'Male', dob: '1990-01-01', email: 'intake-check@example.com', cell: '8435550100', home: '8435550101', work: '8435550102', emergPhone: '8435550103' };
}
test('intake requires the medical acknowledgment, both agreements and both signatures', () => {
  const answers = completeIntake();
  expect(validateIntakeAnswers(answers).name).toBe('Intake Verification Client');
  for (const key of ['ack1', 'ack2', 'ack3', 'sig1', 'sig2']) expect(() => validateIntakeAnswers({ ...answers, [key]: '' })).toThrow();
});
test('SMS choices are optional, while an under-18 participant needs a named parent or guardian signature', () => {
  const answers = completeIntake();
  expect(validateIntakeAnswers({ ...answers, smsClassConsent: '', smsMarketingConsent: '' }).smsClassConsent).toBe('');
  expect(validateIntakeAnswers({ ...answers, smsClassConsent: 'Yes' }).smsClassConsent).toBe('Yes');
  expect(() => validateIntakeAnswers({ ...answers, cell: 'not-a-phone', smsClassConsent: 'Yes' })).toThrow();
  expect(() => validateIntakeAnswers({ ...answers, dob: '2020-01-01' })).toThrow('parent or legal guardian');
  expect(() => validateIntakeAnswers({ ...answers, dob: '2020-01-01', signerCapacity: 'I am the parent or legal guardian signing for a minor', minorName: '' })).toThrow();
  expect(validateIntakeAnswers({ ...answers, dob: '2020-01-01', signerCapacity: 'I am the parent or legal guardian signing for a minor', minorName: 'Minor Participant' }).minorName).toBe('Minor Participant');
});
test('Yes health answers require the corresponding detail, while No does not', () => {
  const answers = { ...completeIntake(), ortho: 'Yes', ortho_detail: '' };
  expect(() => validateIntakeAnswers(answers)).toThrow();
  expect(validateIntakeAnswers({ ...answers, ortho_detail: 'Previous shoulder injury' }).ortho_detail).toBe('Previous shoulder injury');
  expect(validateIntakeAnswers({ ...answers, ortho: 'No' }).ortho).toBe('No');
});
test('training considerations are reported history only, with no inferred conditions', () => {
  expect(intakeHighlights({ ortho: 'Yes', ortho_detail: 'Previous shoulder injury', backpain: 'No', goal1: 'Improve balance' })).toEqual([{ label: 'Do you have, or have you had, any injuries or orthopedic problems?', detail: 'Previous shoulder injury' }]);
  expect(intakeHighlights({})).toEqual([]);
});
test('unknown fields, invalid options and out-of-range ratings are rejected', () => {
  for (const patch of [{ coach_id: 'forged' }, { stressLife: '11' }, { therapies: ['Unknown'] }, { ortho: 'Maybe' }]) expect(() => validateIntakeAnswers({ ...completeIntake(), ...patch })).toThrow();
});
