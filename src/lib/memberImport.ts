import { addDaysToKey } from '@/lib/studioTime';

/** Turning a PunchPass export into the members to carry over. The database repeats every check; this is for the preview. */
export type ImportField = 'email' | 'first_name' | 'last_name' | 'full_name' | 'phone' | 'pass' | 'credits' | 'next_billing_date' | 'credits_expire_on' | 'prior_classes' | 'status';
export const IMPORT_FIELDS: { field: ImportField; label: string; hint: string }[] = [
  { field: 'email', label: 'Email', hint: 'Required. Members activate with this address.' },
  { field: 'first_name', label: 'First name', hint: '' },
  { field: 'last_name', label: 'Last name', hint: '' },
  { field: 'full_name', label: 'Full name', hint: 'Only if first and last name share one column.' },
  { field: 'phone', label: 'Phone', hint: '' },
  { field: 'pass', label: 'Pass or membership name', hint: 'Used to decide which plan each person continues on.' },
  { field: 'credits', label: 'Classes remaining', hint: '' },
  { field: 'next_billing_date', label: 'Next billing date', hint: 'Required for memberships: their first charge here waits until this date.' },
  { field: 'credits_expire_on', label: 'Pass expiry date', hint: 'For class packs.' },
  { field: 'prior_classes', label: 'Total classes attended', hint: 'Lifetime visits in PunchPass, so class milestones carry over.' },
  { field: 'status', label: 'Payment status', hint: 'Unpaid memberships are held back until settled in PunchPass.' },
];
export type PlanChoice = 'drake_foundation_four_week' | 'drake_longevity_four_week' | 'pack' | 'skip';
export const PLAN_CHOICE_LABEL: Record<PlanChoice, string> = {
  drake_foundation_four_week: 'Foundation / Gold (8 classes, $225)',
  drake_longevity_four_week: 'Longevity / VIP Unlimited ($250)',
  pack: 'Class pack (carry remaining classes only)',
  skip: 'Do not carry over',
};
export const MAX_IMPORT_ROWS = 1000;
export const RENEWAL_WINDOW_DAYS = 92;

// Order matters: the more specific columns claim their header before the general "pass" pattern can.
const HEADER_PATTERNS: [ImportField, RegExp][] = [
  ['email', /e ?mail/],
  ['first_name', /first|given/],
  ['last_name', /last|surname|family/],
  ['full_name', /^(name|full name|customer|customer name|member|member name|client|client name)$/],
  ['phone', /phone|mobile|cell/],
  ['next_billing_date', /next (billing|payment|charge|bill|renewal)|current period|period ends?|billing date/],
  ['credits_expire_on', /expir/],
  ['prior_classes', /total (visits|attend|check ?ins|classes)|attended|attendance|lifetime/],
  // Dollar columns such as PunchPass "Remaining Value" must never be read as classes.
  ['credits', /^(?!.*(value|amount|price|revenue|renewal|issued|\$)).*(remaining|left|balance|credits|visits|punches|uses)/],
  ['status', /^(status|payment status|paid status)$/],
  ['pass', /pass|plan|membership|product|subscription/],
];

export function guessColumns(headers: string[]): Partial<Record<ImportField, number>> {
  const clean = headers.map(header => header.toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim());
  const taken = new Set<number>();
  const columns: Partial<Record<ImportField, number>> = {};
  for (const [field, pattern] of HEADER_PATTERNS) {
    const index = clean.findIndex((header, position) => !taken.has(position) && pattern.test(header));
    if (index >= 0) { columns[field] = index; taken.add(index); }
  }
  return columns;
}

export function guessPlan(passName: string): PlanChoice {
  const name = passName.toLowerCase();
  if (!name.trim()) return 'pack';
  if (/intro|trial|free|community|comp\b|staff|one week|new member special/.test(name)) return 'skip';
  if (/unlimited|vip|longevity/.test(name)) return 'drake_longevity_four_week';
  if (/foundation|gold|member|month|recurring|autopay|subscription/.test(name)) return 'drake_foundation_four_week';
  return 'pack';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
function dateKey(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
/** Reads the date formats PunchPass and spreadsheets produce (2027-01-05, 1/5/2027, 1/5/27, Jan 5, 2027, 5 January 2027) as a calendar day. */
export function parseDate(value: string): string | null {
  const text = value.trim();
  if (!text) return null;
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(text);
  if (match) return dateKey(+match[1], +match[2], +match[3]);
  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/.exec(text);
  if (match) return dateKey(match[3].length === 2 ? 2000 + +match[3] : +match[3], +match[1], +match[2]);
  match = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(text);
  if (match) { const month = MONTHS.indexOf(match[1].slice(0, 3).toLowerCase()); return month < 0 ? null : dateKey(+match[3], month + 1, +match[2]); }
  match = /^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3,9})\.?,?\s+(\d{4})/.exec(text);
  if (match) { const month = MONTHS.indexOf(match[2].slice(0, 3).toLowerCase()); return month < 0 ? null : dateKey(+match[3], month + 1, +match[1]); }
  return null;
}

export interface ImportRow {
  line: number; email: string; first_name: string; last_name: string; phone: string; source_pass: string;
  plan_key: string | null; credits: number; next_billing_date: string | null; credits_expire_on: string | null; prior_classes: number;
  /** Why this person will not be carried over, or null when they are ready. */
  problem: string | null;
}
const PREPAID = /12.?month|up ?front|annual|prepaid|paid in full/i;
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function normalizeImportEmail(value: string) { return value.trim().toLowerCase(); }
/** A guessed email must never grant someone else's transferred credits or history. */
export function importEmailProblem(email: string): string | null {
  if (!EMAIL.test(email)) return 'Email address is missing or not valid';
  if (/@(?:gmail|yahoo|icloud|hotmail|outlook|aol)\.(?:con|cmo|comm|co)$/i.test(email)) return 'Email domain may contain a typo; confirm the address before importing';
  return null;
}

export function buildImportRows(rows: string[][], columns: Partial<Record<ImportField, number>>, planFor: (pass: string) => PlanChoice, today: string): ImportRow[] {
  const cell = (row: string[], field: ImportField) => { const column = columns[field]; return (column == null ? '' : row[column] ?? '').trim(); };
  const latestRenewal = addDaysToKey(today, RENEWAL_WINDOW_DAYS);
  const seen = new Set<string>();
  return rows.map((row, index) => {
    const email = normalizeImportEmail(cell(row, 'email'));
    const full = cell(row, 'full_name').split(/\s+/).filter(Boolean);
    const pass = cell(row, 'pass');
    const choice = planFor(pass);
    const isPlan = choice === 'drake_foundation_four_week' || choice === 'drake_longevity_four_week';
    const creditText = cell(row, 'credits');
    const counted = /-?\d+/.exec(creditText);
    const credits = choice === 'drake_longevity_four_week' || !counted ? 0 : parseInt(counted[0], 10);
    const renewalText = cell(row, 'next_billing_date');
    const expiryText = cell(row, 'credits_expire_on');
    const expiry = parseDate(expiryText);
    // PunchPass keeps recurring memberships (Active Memberships, "Current Period Ends") apart from passes (Active Passes, "Expires On").
    // In a passes file only prepaid memberships belong here, and the end of what they paid for is when billing starts.
    const fromPasses = columns.next_billing_date == null;
    const prepaid = PREPAID.test(pass);
    const renewal = fromPasses ? (prepaid ? expiry : null) : parseDate(renewalText);
    const unpaid = /unpaid|past due|failed|declin/i.test(cell(row, 'status'));
    let problem: string | null = null;
    if (importEmailProblem(email)) problem = importEmailProblem(email);
    else if (seen.has(email)) problem = 'Listed more than once in this file';
    else if (choice === 'skip') problem = 'Not carried over (this pass type is skipped)';
    else if (credits < 0 || credits > 200) problem = 'Classes remaining does not look right';
    else if (isPlan && fromPasses && !prepaid) problem = 'Recurring membership: carried over from the Active Memberships file';
    else if (isPlan && unpaid) problem = 'Latest payment is unpaid; settle it in PunchPass first';
    else if (isPlan && !renewal) problem = (fromPasses ? expiryText : renewalText) ? 'Next billing date could not be read' : 'Next billing date is missing';
    else if (isPlan && renewal && renewal < today) problem = 'Next billing date is in the past';
    else if (isPlan && renewal && renewal > latestRenewal) problem = 'Next billing date is more than 3 months away';
    else if (!isPlan && unpaid) problem = 'Pass is unpaid; settle it in PunchPass first';
    else if (!isPlan && credits === 0) problem = 'No classes remaining to carry over';
    else if (!isPlan && expiryText && !expiry) problem = 'Pass expiry date could not be read';
    else if (!isPlan && expiry && expiry < today) problem = 'These classes have already expired';
    if (EMAIL.test(email)) seen.add(email);
    return {
      line: index + 2, email, first_name: cell(row, 'first_name') || full[0] || '', last_name: cell(row, 'last_name') || full.slice(1).join(' '), phone: cell(row, 'phone'), source_pass: pass,
      plan_key: isPlan ? choice : null, credits, next_billing_date: isPlan ? renewal : null,
      // Membership classes last until the renewal date; only packs carry their own expiry.
      credits_expire_on: isPlan ? null : expiry, problem,
      prior_classes: Math.min(Math.max(parseInt(/\d+/.exec(cell(row, 'prior_classes'))?.[0] ?? '0', 10), 0), 5000),
    };
  });
}
