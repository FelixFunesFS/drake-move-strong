/** Shapes and checks for a custom email sequence built in Admin → Messaging. The database repeats every check. */
export const MAX_SEQUENCE_EMAILS = 8;
export const MAX_DELAY_HOURS = 4320;

export interface StepDraft {
  delay: string;
  unit: 'hours' | 'days';
  subject: string;
  heading: string;
  body: string;
  ctaLabel: string;
  ctaPath: string;
}

export interface StepPayload {
  delay_hours: number;
  subject: string;
  heading: string;
  body: string;
  cta_label: string | null;
  cta_path: string | null;
}

export const emptyStep = (delay = '0', unit: StepDraft['unit'] = 'hours'): StepDraft => ({ delay, unit, subject: '', heading: '', body: '', ctaLabel: '', ctaPath: '' });

export function delayHours(step: Pick<StepDraft, 'delay' | 'unit'>): number {
  const value = Number(step.delay);
  if (step.delay.trim() === '' || !Number.isInteger(value)) return Number.NaN;
  return step.unit === 'days' ? value * 24 : value;
}

export function toStepPayload(step: StepDraft): StepPayload {
  const label = step.ctaLabel.trim();
  const path = step.ctaPath.trim();
  return { delay_hours: delayHours(step), subject: step.subject.trim(), heading: step.heading.trim(), body: step.body.trim(), cta_label: label && path ? label : null, cta_path: label && path ? path : null };
}

/** Returns the first problem with one email, or null. `previousHours` is the delay of the email before it. */
export function stepProblem(step: StepDraft, position: number, previousHours: number | null): string | null {
  const label = `Email ${position}`;
  const hours = delayHours(step);
  if (Number.isNaN(hours) || hours < 0 || hours > MAX_DELAY_HOURS) return `${label}: enter a whole number of hours or days, up to 180 days.`;
  if (previousHours !== null && hours <= previousHours) return `${label} must be sent later than the email before it.`;
  return contentProblem(step, label);
}

/** Returns the first problem with an email's wording, or null: what a preview needs before it can be drawn. */
export function contentProblem(step: StepDraft, label: string): string | null {
  if (step.subject.trim().length < 3 || step.subject.trim().length > 200) return `${label} needs a subject of 3 to 200 characters.`;
  if (step.heading.trim().length < 2 || step.heading.trim().length > 120) return `${label} needs a heading of 2 to 120 characters.`;
  if (step.body.trim().length < 10 || step.body.trim().length > 4000) return `${label} needs 10 to 4,000 characters of text.`;
  if (Boolean(step.ctaLabel.trim()) !== Boolean(step.ctaPath.trim())) return `${label}: a button needs both a label and a page.`;
  if (step.ctaLabel.trim().length > 60) return `${label}: keep the button label under 60 characters.`;
  return null;
}

/** Returns the first problem with a whole new sequence, or null when it can be saved. */
export function sequenceProblem(name: string, steps: StepDraft[]): string | null {
  if (name.trim().length < 3 || name.trim().length > 80) return 'Give the sequence a name of 3 to 80 characters.';
  if (steps.length < 1 || steps.length > MAX_SEQUENCE_EMAILS) return `A sequence needs 1 to ${MAX_SEQUENCE_EMAILS} emails.`;
  let previous: number | null = null;
  for (const [index, step] of steps.entries()) {
    const problem = stepProblem(step, index + 1, previous);
    if (problem) return problem;
    previous = delayHours(step);
  }
  return null;
}

/** "Right away", "After 6 h", "Day 3": how a delay reads in the sequence list. */
export const describeDelay = (hours: number) => hours === 0 ? 'Right away' : hours < 24 ? `After ${hours} h` : `Day ${Math.round(hours / 24)}`;
