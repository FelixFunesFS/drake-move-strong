import { INTAKE_SCHEMA, isFieldVisible, detailKey, isAtLeast18, normalizeUsMobile, type IntakeAnswers } from './intakeSchema.ts';

export function validateIntakeAnswers(input: unknown): IntakeAnswers {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Intake answers are required.');
  const answers: IntakeAnswers = {};
  const fields = INTAKE_SCHEMA.flatMap(step => step.fields);
  const allowed = new Set(fields.flatMap(field => [field.k, detailKey(field.k), ...(field.items?.map(item => item.k) || [])]));
  for (const [key, value] of Object.entries(input)) {
    if (!allowed.has(key)) throw new Error('Unknown intake answer.');
    if (typeof value === 'string' && value.length <= (key.startsWith('sig') ? 500000 : 5000)) answers[key] = value;
    else if (Array.isArray(value) && value.length <= 20 && value.every(item => typeof item === 'string' && item.length <= 200)) answers[key] = value;
    else throw new Error('Invalid intake answer.');
  }
  for (const field of fields.filter(field => isFieldVisible(field, answers))) {
    const value = answers[field.k];
    if (field.t === 'group') {
      for (const item of field.items || []) if (answers[item.k] !== undefined && !['Yes', 'No'].includes(String(answers[item.k]))) throw new Error('Complete the medical history.');
      continue;
    }
    if (field.req && (!value || (typeof value === 'string' && !value.trim()))) throw new Error(`Complete: ${field.q}`);
    if (value === undefined || field.t === 'legal') continue;
    if (field.t === 'checks') {
      if (!Array.isArray(value) || value.some(item => !field.o?.includes(item))) throw new Error('Invalid therapy selection.');
      continue;
    }
    if (typeof value !== 'string') throw new Error('Invalid answer format.');
    if (field.t === 'ack' && field.req && value !== 'Yes') throw new Error('Accept all required agreements.');
    if (field.t === 'sig' && !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(value)) throw new Error('Draw both signatures.');
    if (field.t === 'yn' && !['Yes', 'No'].includes(value)) throw new Error('Choose Yes or No.');
    if (field.o && !field.o.includes(value)) throw new Error('Invalid answer selection.');
    if (field.t === 'scale' && !/^(10|[1-9])$/.test(value)) throw new Error('Choose a rating from 1 to 10.');
    if (field.t === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) throw new Error('Enter a valid email.');
    if (field.t === 'tel' && !/^[0-9+()\-.\s]{7,25}$/.test(value.trim())) throw new Error('Enter a valid phone.');
    if (field.t === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || Date.parse(value) > Date.now())) throw new Error('Enter a valid birth date.');
    if (field.ynDetail && value === 'Yes' && !String(answers[detailKey(field.k)] || '').trim()) throw new Error(`Add details: ${field.q}`);
  }
  if (answers.signerCapacity === 'I am at least 18 and signing for myself' && !isAtLeast18(String(answers.dob || ''))) {
    throw new Error('A parent or legal guardian must sign for a participant under 18.');
  }
  if ((answers.smsClassConsent === 'Yes' || answers.smsMarketingConsent === 'Yes') && !normalizeUsMobile(answers.cell)) {
    throw new Error('Enter a valid US mobile number or clear the optional text-message choices.');
  }
  return answers;
}

export function intakeHighlights(answers: IntakeAnswers) {
  const keys = new Set(['bp', 'heart', 'circ', 'seiz', 'dizzy', 'asthma', 'diab', 'cardiac', 'surgery', 'backpain', 'ortho', 'pregnant']);
  return INTAKE_SCHEMA.flatMap(step => step.fields.flatMap(field => field.items || [field]))
    .filter(field => keys.has(field.k) && answers[field.k] === 'Yes')
    .map(field => ({ label: field.q, detail: String(answers[detailKey(field.k)] || '') }));
}
