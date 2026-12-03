import { centsToUsd, pct } from '@/lib/reportingMetrics';
import { formatStudio } from '@/lib/studioTime';
import { Bars, ReportState, ReportTable, Stat, StatGrid, useAdminReport, type ReportScope } from './shared';

const day = (value: string) => formatStudio(value, { month: 'short', day: 'numeric', year: 'numeric' });
const weekOf = (value: string) => formatStudio(`${value}T12:00:00Z`, { month: 'short', day: 'numeric' });

interface Revenue {
  collected_cents: number; refunded_cents: number; payments_count: number; outstanding_cents: number; open_invoices: number; failed_payments: number; recovered_payments: number;
  recurring_now_cents: number; new_cents: number; expansion_cents: number; contraction_cents: number; churned_cents: number;
  by_week: { week: string; collected_cents: number; refunded_cents: number; payments: number }[];
  payments: { paid_at: string; member: string; email: string; description: string; amount_cents: number; refunded_cents: number }[];
}
export function RevenuePanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Revenue>('revenue', scope);
  const data = query.data;
  return (
    <ReportState query={query}>
      {data && <>
        <StatGrid>
          <Stat label="Collected" value={centsToUsd(data.collected_cents - data.refunded_cents)} hint={data.refunded_cents ? `after ${centsToUsd(data.refunded_cents)} refunded` : `${data.payments_count} payments`} />
          <Stat label="Recurring / 4 weeks" value={centsToUsd(data.recurring_now_cents)} hint="Active memberships today" />
          <Stat label="Outstanding" value={centsToUsd(data.outstanding_cents)} hint={`${data.open_invoices} unpaid invoice${data.open_invoices === 1 ? '' : 's'}`} tone={data.outstanding_cents > 0 ? 'warn' : undefined} />
          <Stat label="Failed payments" value={data.failed_payments} hint={`${data.recovered_payments} recovered`} tone={data.failed_payments > data.recovered_payments ? 'warn' : undefined} />
        </StatGrid>
        <section className="space-y-3">
          <h3 className="font-hero text-lg uppercase">Recurring revenue changes</h3>
          <StatGrid>
            <Stat label="New" value={`+${centsToUsd(data.new_cents)}`} hint="Memberships started" tone="good" />
            <Stat label="Upgrades" value={`+${centsToUsd(data.expansion_cents)}`} hint="Moved to a higher plan" />
            <Stat label="Downgrades" value={`−${centsToUsd(data.contraction_cents)}`} hint="Moved to a lower plan" />
            <Stat label="Cancelled" value={`−${centsToUsd(data.churned_cents)}`} hint="Memberships ended" tone={data.churned_cents > 0 ? 'warn' : undefined} />
          </StatGrid>
        </section>
        <Bars title="Collected by week" format={centsToUsd} items={data.by_week.map(week => ({ label: `Week of ${weekOf(week.week)}`, value: week.collected_cents - week.refunded_cents, hint: `${week.payments} payments` }))} />
        <ReportTable title="Payments" description="Every payment in this period, newest first." filename="drake-fitness-payments.csv" empty="No payments in this period." rows={data.payments}
          columns={[
            { label: 'Date', value: row => day(row.paid_at) }, { label: 'Member', value: row => row.member || row.email }, { label: 'Email', value: row => row.email },
            { label: 'For', value: row => row.description },
            { label: 'Paid', align: 'right', value: row => centsToUsd(row.amount_cents), csv: row => (row.amount_cents / 100).toFixed(2) },
            { label: 'Refunded', align: 'right', value: row => row.refunded_cents ? centsToUsd(row.refunded_cents) : '—', csv: row => (row.refunded_cents / 100).toFixed(2) },
          ]} />
      </>}
    </ReportState>
  );
}

interface Memberships {
  active: number; past_due: number; on_hold: number; ending: number; cancelled_30d: number; intro_active: number; pack_holders: number;
  by_plan: { plan: string; active: number; past_due: number; on_hold: number; recurring_cents: number }[];
  growth: { week: string; started: number; cancelled: number }[];
  members: { member: string; email: string; plan: string; status: string; since: string; renews: string | null }[];
}
export function MembershipsPanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Memberships>('memberships', scope);
  const data = query.data;
  const net = data ? data.growth.reduce((sum, week) => sum + week.started - week.cancelled, 0) : 0;
  return (
    <ReportState query={query}>
      {data && <>
        <StatGrid>
          <Stat label="Active members" value={data.active} hint={`${data.on_hold} on hold · ${data.ending} ending`} />
          <Stat label="Past due" value={data.past_due} tone={data.past_due ? 'warn' : undefined} hint="Payment needs attention" />
          <Stat label="Net growth, 12 weeks" value={`${net >= 0 ? '+' : ''}${net}`} tone={net > 0 ? 'good' : net < 0 ? 'warn' : undefined} hint={`${data.cancelled_30d} cancelled in 30 days`} />
          <Stat label="Intro & packs" value={data.intro_active + data.pack_holders} hint={`${data.intro_active} on intro · ${data.pack_holders} with a class pack`} />
        </StatGrid>
        <ReportTable title="Members by plan" filename="drake-fitness-members-by-plan.csv" empty="No recurring memberships yet." rows={data.by_plan}
          columns={[
            { label: 'Plan', value: row => row.plan }, { label: 'Active', align: 'right', value: row => row.active }, { label: 'Past due', align: 'right', value: row => row.past_due },
            { label: 'On hold', align: 'right', value: row => row.on_hold }, { label: 'Recurring / 4 weeks', align: 'right', value: row => centsToUsd(row.recurring_cents), csv: row => (row.recurring_cents / 100).toFixed(2) },
          ]} />
        <ReportTable title="Weekly growth" description="Memberships started and ended in each of the last 12 weeks." filename="drake-fitness-membership-growth.csv" empty="No history yet." rows={data.growth}
          columns={[
            { label: 'Week of', value: row => weekOf(row.week), csv: row => row.week }, { label: 'Started', align: 'right', value: row => row.started },
            { label: 'Ended', align: 'right', value: row => row.cancelled }, { label: 'Net', align: 'right', value: row => row.started - row.cancelled },
          ]} />
        <ReportTable title="Current members" filename="drake-fitness-current-members.csv" empty="No current members." rows={data.members}
          columns={[
            { label: 'Member', value: row => row.member || row.email }, { label: 'Email', value: row => row.email }, { label: 'Plan', value: row => row.plan }, { label: 'Status', value: row => row.status.replace('_', ' ') },
            { label: 'Member since', value: row => day(row.since) }, { label: 'Renews', value: row => row.renews ? day(row.renews) : '—' },
          ]} />
      </>}
    </ReportState>
  );
}

interface Retention { members_ever: number; avg_tenure_days: number; paying_members: number; lifetime_value_cents: number; cohorts: { cohort: string; members: number; pct_30: number | null; pct_60: number | null; pct_90: number | null; pct_180: number | null }[] }
export function RetentionPanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Retention>('retention', scope);
  const data = query.data;
  const share = (value: number | null) => value == null ? 'Too early' : `${value}%`;
  return (
    <ReportState query={query}>
      {data && <>
        <StatGrid>
          <Stat label="Lifetime value" value={centsToUsd(data.lifetime_value_cents)} hint={`Average paid so far by ${data.paying_members} paying member${data.paying_members === 1 ? '' : 's'}`} />
          <Stat label="Average tenure" value={`${data.avg_tenure_days} days`} hint={`About ${Math.round(data.avg_tenure_days / 28)} billing cycles`} />
          <Stat label="Members ever" value={data.members_ever} hint="Had a recurring membership" />
          <Stat label="Still here" value={`${pct(data.cohorts.reduce((sum, cohort) => sum + Math.round(cohort.members * (cohort.pct_30 ?? 100) / 100), 0), data.members_ever)}%`} hint="Kept at least 30 days (where known)" />
        </StatGrid>
        <ReportTable title="Retention by starting month" description="Share of members who started that month and were still members after 30, 60, 90 and 180 days." filename="drake-fitness-retention.csv" empty="Retention appears once memberships have started." rows={data.cohorts}
          columns={[
            { label: 'Started', value: row => formatStudio(`${row.cohort}-15T12:00:00Z`, { month: 'long', year: 'numeric' }), csv: row => row.cohort }, { label: 'Members', align: 'right', value: row => row.members },
            { label: '30 days', align: 'right', value: row => share(row.pct_30), csv: row => row.pct_30 }, { label: '60 days', align: 'right', value: row => share(row.pct_60), csv: row => row.pct_60 },
            { label: '90 days', align: 'right', value: row => share(row.pct_90), csv: row => row.pct_90 }, { label: '180 days', align: 'right', value: row => share(row.pct_180), csv: row => row.pct_180 },
          ]} />
      </>}
    </ReportState>
  );
}
