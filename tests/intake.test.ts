import { expect, test } from 'bun:test';
import { INTAKE_SCHEMA, type IntakeAnswers } from '../supabase/functions/_shared/intakeSchema';
import { validateIntakeAnswers, intakeHighlights } from '../supabase/functions/_shared/intakeValidation';

export function completeIntake(): IntakeAnswers {
  const answers: IntakeAnswers = {};
  for (const field of INTAKE_SCHEMA.flatMap(step => step.fields)) {
    if (field.t === 'legal' || field.t === 'group') continue;
    answers[field.k] = field.t === 'ack' ? 'Yes' : field.t === 'sig' ? 'data:image/png;base64,aGVsbG8=' : field.t === 'checks' ? [] : field.t === 'yn' ? 'No' : field.t === 'scale' ? '5' : field.o?.[0] || 'Test answer';
  }
  return { ...answers, name: 'Intake Verification Client', sex: 'Male', dob: '1990-01-01', email: 'intake-check@example.com', cell: '8435550100', home: '8435550101', work: '8435550102', emergPhone: '8435550103' };
}
test('intake requires both agreement acknowledgments and signatures', () => {
  const answers = completeIntake();
  expect(validateIntakeAnswers(answers).name).toBe('Intake Verification Client');
  for (const key of ['ack1', 'ack2', 'sig1', 'sig2']) expect(() => validateIntakeAnswers({ ...answers, [key]: '' })).toThrow();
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
