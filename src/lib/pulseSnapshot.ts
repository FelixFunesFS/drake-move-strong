import { parseCsv } from './csv';
import { addDaysToKey, formatStudioDate } from './studioTime';

export const SNAPSHOT_PERIODS = [
  ['week', 'This week'], ['month', 'This month'],
  ['12m', 'Trailing 12 months'], ['90', 'Last 90 days'], ['28', 'Last 28 days'],
  ['year', 'Year to date'], ['all', 'All-time archive'],
] as const;
export const DEFAULT_SNAPSHOT_PERIOD = 'week';
/** Twelve calendar months through the export date, not thirteen partial bars. */
export function snapshotPeriodStart(end: string, period: string) {
  if (period === 'week') {
    const weekday = new Date(`${end}T12:00:00Z`).getUTCDay();
    return addDaysToKey(end, -((weekday + 6) % 7));
  }
  if (period === 'month') return `${end.slice(0, 7)}-01`;
  if (period === '12m') {
    const [year, month] = end.split('-').map(Number);
    const start = new Date(Date.UTC(year, month - 12, 1));
    return start.toISOString().slice(0, 10);
  }
  if (period === '90') return addDaysToKey(end, -89);
  if (period === '28') return addDaysToKey(end, -27);
  if (period === 'year') return `${end.slice(0, 4)}-01-01`;
  return '1950-01-01';
}
export function snapshotMonthLabel(month: string) {
  return formatStudioDate(`${month}-01`, { month: 'short', year: '2-digit' });
}
export function snapshotMonthlySeries(rows: SnapshotReport['monthly'], end: string, period: string) {
  if (period === 'all') return rows;
  const from = snapshotPeriodStart(end, period).slice(0, 7);
  const last = end.slice(0, 7);
  const series: SnapshotReport['monthly'] = [];
  let month = from;
  while (month <= last) {
    series.push(rows.find(row => row.month === month) ?? { month, attended: 0, people: 0 });
    const [year, number] = month.split('-').map(Number);
    month = new Date(Date.UTC(year, number, 1)).toISOString().slice(0, 7);
  }
  return series;
}

export type SnapshotKind = 'attendance' | 'memberships' | 'passes';
export const SNAPSHOT_LABELS: Record<SnapshotKind, string> = { attendance: 'Attendance history', memberships: 'Active memberships', passes: 'Active passes' };
const required: Record<SnapshotKind, string[]> = {
  attendance: ['AttendanceID', 'CustomerID', 'Class Date', 'No Show', 'Late Cancel'],
  memberships: ['Customer ID', 'Membership', 'Current Period Ends', 'Status'],
  passes: ['Customer Email', 'Pass ID', 'Pass', 'Punches Left', 'Expires On'],
};
const day = (value: string) => {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || new Date(`${value}T12:00:00Z`).toISOString().slice(0, 10) !== value) throw new Error(`Invalid export date: ${value}`);
  return value;
};
export function snapshotPassKind(name: string) {
  if (/12.?month|up.?front|prepaid|annual/i.test(name)) return 'Prepaid annual';
  if (/intro|trial/i.test(name)) return 'Legacy intro';
  if (/membership/i.test(name)) return 'Membership-cycle pass';
  if (/pack/i.test(name)) return 'Class pack';
  return 'Other / special';
}
/** Only reporting fields are retained. No prices, permissions, credits or billing records are inferred. */
export function parseSnapshotCsv(kind: SnapshotKind, text: string) {
  const [headers, ...rows] = parseCsv(text);
  if (!headers || required[kind].some(header => !headers.includes(header))) throw new Error(`Choose the PunchPass ${SNAPSHOT_LABELS[kind].toLowerCase()} export.`);
  const seen = new Set<string>();
  return rows.map(row => {
    const get = (header: string) => row[headers.indexOf(header)] ?? '';
    const email = get('Customer Email').toLowerCase();
    const name = `${get(kind === 'attendance' ? 'First name' : 'First Name')} ${get(kind === 'attendance' ? 'Last name' : 'Last Name')}`.trim();
    const id = get(kind === 'attendance' ? 'AttendanceID' : kind === 'passes' ? 'Pass ID' : 'Customer ID');
    if (!id || seen.has(id)) throw new Error('The export has a missing or duplicate source ID. Check the file before replacing the snapshot.');
    seen.add(id);
    const customer_id = kind === 'attendance' ? get('CustomerID') : kind === 'memberships' ? get('Customer ID') : email || `pass:${id}`;
    if (kind === 'attendance') {
      const flag = (header: string) => {
        const value = get(header).toLowerCase();
        if (!['true', 'false'].includes(value)) throw new Error(`Invalid ${header} flag.`);
        return value === 'true';
      };
      const instructor = get('Instructor');
      return { id, customer_id, name, email, day: day(get('Class Date')), time: get('Class Time'), class: get('Class'), instructor: /nick\s+poppa/i.test(instructor) ? 'Drake Fitness instructor' : instructor, no_show: flag('No Show'), late_cancel: flag('Late Cancel') };
    }
    if (kind === 'memberships') return { customer_id, name, email, plan: get('Membership'), started: day(get('Started')), renews: day(get('Current Period Ends')), status: get('Status') };
    const raw = get('Punches Left');
    const punches = raw === '' || /unlimited/i.test(raw) ? null : Number(raw);
    if (punches !== null && (!Number.isFinite(punches) || punches < 0)) throw new Error('Invalid remaining punches. Dollar values are never classes.');
    return { id, customer_id, name, email, pass: get('Pass'), active_on: day(get('Active On')), expires_on: day(get('Expires On')), punches, status: get('Status'), kind: snapshotPassKind(get('Pass')) };
  });
}

export interface SnapshotReport {
  as_of: string; files: Record<SnapshotKind, string>;
  stats: { attendance_rows: number; lifetime_attended: number; unique_attendees: number; first_day: string; last_day: string; attended: number; no_shows: number; late_cancels: number; period_people: number; subscriptions: number; paid_subscriptions: number; unpaid_subscriptions: number; passes: number; pass_holders: number; period_rows: number; no_show_rate: number | null; late_cancel_rate: number | null; avg_monthly_visits: number | null };
  groups: { dimension: string; label: string; attended: number; no_shows: number; late_cancels: number }[];
  monthly: { month: string; attended: number; people: number }[];
  people: { customer_id: string; name: string; email: string; classes: number; first_class: string; last_class: string }[];
  plans: { plan: string; subscriptions: number; paid: number; needs_review: number }[];
  memberships: { customer_id: string; name: string; email: string; plan: string; started: string | null; renews: string | null; status: string }[];
  passes: { id: string; name: string; email: string; pass: string; expires_on: string | null; punches: number | null; status: string; kind: string }[];
  pass_groups: { kind: string; passes: number; people: number; punches: number | null }[];
  pulse?: {
    week: SnapshotWindow; month: SnapshotWindow;
    current: { memberships: number; packs: number; prepaid: number; intros: number; specials: number; unpaid: number; intro_starts: number; promo_starts: number };
    sessions: SnapshotSessionGroup[];
    trend: { key: string; attended: number }[];
    excluded_session_rows: number;
  };
}

export interface SnapshotWindow { visits: number; people: number; first_visits: number; sessions: number }
export interface SnapshotSessionGroup { dimension: string; label: string; sessions: number; attended: number; average: number; studio: number; zoom: number; no_shows: number; late_cancels: number; first_day: string; last_day: string }