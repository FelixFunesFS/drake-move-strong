import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { centsToUsd, pct } from '@/lib/reportingMetrics';
import { formatStudio } from '@/lib/studioTime';
import { ChartPanel, EmptyChart, ReportData, ReportDrilldown } from './Visuals';
import { CHART_TOOLTIP_STYLE } from './chartTheme';
import { ReportState, ReportTable, Stat, StatGrid, useAdminReport, type ReportScope } from './shared';

const day = (value: string) => formatStudio(value, { month: 'short', day: 'numeric', year: 'numeric' });
const weekOf = (value: string) => formatStudio(`${value}T12:00:00Z`, { month: 'short', day: 'numeric' });
const dollars = (cents: number) => cents / 100;
const moneyTick = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(value);

interface Revenue {
  collected_cents: number; refunded_cents: number; payments_count: number; outstanding_cents: number; open_invoices: number; failed_payments: number; recovered_payments: number;
  recurring_now_cents: number; new_cents: number; expansion_cents: number; contraction_cents: number; churned_cents: number;
  by_week: { week: string; collected_cents: number; refunded_cents: number; payments: number; recurring_cents: number; one_time_cents: number }[];
  payments: { paid_at: string; member: string; email: string; description: string; amount_cents: number; refunded_cents: number }[];
}
export function RevenuePanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Revenue>('revenue', scope);
  const [paymentsOpen, setPaymentsOpen] = useState(false);
  const data = query.data;
  const trend = data?.by_week.map(week => ({ ...week, label: weekOf(week.week), recurring: dollars(week.recurring_cents), oneTime: dollars(week.one_time_cents) })) ?? [];
  const movement = data ? [
    { label: 'New', value: dollars(data.new_cents) }, { label: 'Upgrades', value: dollars(data.expansion_cents) },
    { label: 'Downgrades', value: -dollars(data.contraction_cents) }, { label: 'Cancelled', value: -dollars(data.churned_cents) },
  ] : [];
  return (
    <ReportState query={query}>
      {data && <>
        <StatGrid>
          <Stat label="Collected" value={centsToUsd(data.collected_cents - data.refunded_cents)} hint={data.refunded_cents ? `after ${centsToUsd(data.refunded_cents)} refunded` : `${data.payments_count} payments`} onClick={() => setPaymentsOpen(true)} />
          <Stat label="Recurring / 4 weeks" value={centsToUsd(data.recurring_now_cents)} hint="Active memberships today" />
          <Stat label="Outstanding" value={centsToUsd(data.outstanding_cents)} hint={`${data.open_invoices} unpaid invoice${data.open_invoices === 1 ? '' : 's'}`} tone={data.outstanding_cents > 0 ? 'warn' : undefined} />
          <Stat label="Failed payments" value={data.failed_payments} hint={`${data.recovered_payments} recovered`} tone={data.failed_payments > data.recovered_payments ? 'warn' : undefined} />
        </StatGrid>
        <div className="grid min-w-0 gap-6 xl:grid-cols-[3fr_2fr]">
          <ChartPanel title="Revenue composition" description="Net collected revenue by week, split between recurring memberships and one-time payments.">
            {trend.length === 0 ? <EmptyChart>No payments in this period.</EmptyChart> : <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} accessibilityLayer>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(value) => centsToUsd(Number(value) * 100)} cursor={{ fill: 'hsl(var(--highlight) / 0.45)' }} />
                  <Bar name="Memberships" dataKey="recurring" stackId="revenue" fill="hsl(var(--primary))" radius={[0, 0, 4, 4]} />
                  <Bar name="One-time" dataKey="oneTime" stackId="revenue" fill="hsl(var(--tide))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>}
            <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-primary" />Memberships</span><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-tide" />One-time</span></div>
          </ChartPanel>
          <ChartPanel title="Recurring revenue movement" description="New and upgraded plans compared with downgrades and cancellations in this period.">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={movement} margin={{ top: 8, right: 8, left: -8, bottom: 0 }} accessibilityLayer>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={false} axisLine={false} tickFormatter={moneyTick} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(value) => centsToUsd(Number(value) * 100)} cursor={{ fill: 'hsl(var(--highlight) / 0.45)' }} />
                  <ReferenceLine y={0} stroke="hsl(var(--border))" />
                  <Bar dataKey="value" name="Recurring change" radius={[4, 4, 0, 0]}>{movement.map(item => <Cell key={item.label} fill={item.value < 0 ? 'hsl(var(--destructive))' : 'hsl(var(--primary))'} />)}</Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartPanel>
        </div>
        <ReportTable title="Payments" description="Every payment in this period, newest first." filename="drake-fitness-payments.csv" empty="No payments in this period." rows={data.payments}
          columns={[
            { label: 'Date', value: row => day(row.paid_at) }, { label: 'Member', value: row => row.member || row.email }, { label: 'Email', value: row => row.email },
            { label: 'For', value: row => row.description },
            { label: 'Paid', align: 'right', value: row => centsToUsd(row.amount_cents), csv: row => (row.amount_cents / 100).toFixed(2) },
            { label: 'Refunded', align: 'right', value: row => row.refunded_cents ? centsToUsd(row.refunded_cents) : '—', csv: row => (row.refunded_cents / 100).toFixed(2) },
          ]} />
        <ReportDrilldown open={paymentsOpen} onOpenChange={setPaymentsOpen} title="Collected payments" description={`${data.payments_count} payments in the selected period. The full payment log and export remain on the report.`}>
          {data.payments.length === 0 ? <EmptyChart>No payments in this period.</EmptyChart> : <ul className="divide-y border-y">
            {data.payments.slice(0, 50).map((payment, index) => <li key={`${payment.paid_at}-${payment.email}-${index}`} className="py-4">
              <div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="break-words font-medium">{payment.member || payment.email}</p><p className="mt-1 break-words text-sm text-muted-foreground">{payment.description} · {day(payment.paid_at)}</p></div><p className="shrink-0 font-hero text-xl">{centsToUsd(payment.amount_cents - payment.refunded_cents)}</p></div>
            </li>)}
          </ul>}
          {data.payments.length > 50 && <p className="mt-4 text-sm text-muted-foreground">Showing the newest 50. Export the report for the full list.</p>}
        </ReportDrilldown>
      </>}
    </ReportState>
  );
}

interface Memberships {
  active: number; past_due: number; on_hold: number; ending: number; cancelled_30d: number; intro_active: number; pack_holders: number;
  by_plan: { plan: string; active: number; past_due: number; on_hold: number; recurring_cents: number }[];
  growth: { week: string; started: number; cancelled: number }[];
  members: { user_id: string; member: string; email: string; plan: string; status: string; since: string; renews: string | null; past_due_since: string | null }[];
}
export function MembershipsPanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Memberships>('memberships', scope);
  const [pastDueOpen, setPastDueOpen] = useState(false);
  const data = query.data;
  const net = data ? data.growth.reduce((sum, week) => sum + week.started - week.cancelled, 0) : 0;
  const pastDue = data?.members.filter(member => member.status === 'past_due') ?? [];
  const growth = data?.growth.map(week => ({ ...week, label: weekOf(week.week) })) ?? [];
  return (
    <ReportState query={query}>
      {data && <>
        <StatGrid>
          <Stat label="Active members" value={data.active} hint={`${data.on_hold} on hold · ${data.ending} ending`} />
          <Stat label="Past due" value={data.past_due} tone={data.past_due ? 'warn' : undefined} hint="Payment needs attention" onClick={() => setPastDueOpen(true)} />
          <Stat label="Net growth, 12 weeks" value={`${net >= 0 ? '+' : ''}${net}`} tone={net > 0 ? 'good' : net < 0 ? 'warn' : undefined} hint={`${data.cancelled_30d} cancelled in 30 days`} />
          <Stat label="Intro & packs" value={data.intro_active + data.pack_holders} hint={`${data.intro_active} on intro · ${data.pack_holders} with a class pack`} />
        </StatGrid>
        <ChartPanel title="Membership growth" description="Memberships started and ended in each of the last 12 weeks.">
          {growth.length === 0 ? <EmptyChart>No membership history yet.</EmptyChart> : <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={growth} margin={{ top: 8, right: 12, left: -20, bottom: 0 }} accessibilityLayer>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Line name="Started" type="monotone" dataKey="started" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ fill: 'hsl(var(--primary))', r: 3 }} activeDot={{ r: 5 }} />
                <Line name="Ended" type="monotone" dataKey="cancelled" stroke="hsl(var(--destructive))" strokeWidth={2} dot={{ fill: 'hsl(var(--destructive))', r: 3 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>}
          <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted-foreground"><span className="flex items-center gap-2"><span className="h-0.5 w-5 bg-primary" />Started</span><span className="flex items-center gap-2"><span className="h-0.5 w-5 bg-destructive" />Ended</span></div>
        </ChartPanel>
        <ReportData>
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
              { label: 'Member', value: row => row.member || row.email, render: row => <Link className="text-link underline-offset-4 hover:underline" to={`/admin/members/${row.user_id}`}>{row.member || row.email}</Link> }, { label: 'Email', value: row => row.email }, { label: 'Plan', value: row => row.plan }, { label: 'Status', value: row => row.status.replace('_', ' ') },
              { label: 'Member since', value: row => day(row.since) }, { label: 'Renews', value: row => row.renews ? day(row.renews) : '—' },
            ]} />
        </ReportData>
        <ReportDrilldown open={pastDueOpen} onOpenChange={setPastDueOpen} title="Past-due members" description="Open a member profile to review their plan and payment recovery options.">
          {pastDue.length === 0 ? <EmptyChart>No past-due memberships. Everything is up to date.</EmptyChart> : <ul className="divide-y border-y">
            {pastDue.map(member => <li key={member.user_id}><Link to={`/admin/members/${member.user_id}`} className="block py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <p className="font-medium text-link">{member.member || member.email}</p><p className="mt-1 break-words text-sm text-muted-foreground">{member.plan} · past due {member.past_due_since ? `since ${day(member.past_due_since)}` : 'now'}</p><p className="mt-1 break-words text-sm text-muted-foreground">{member.email}</p>
            </Link></li>)}
          </ul>}
        </ReportDrilldown>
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
        <ChartPanel title="Retention by starting month" description="The share of each new-member group still active after 30, 60, 90 and 180 days. Darker cells mean stronger retention.">
          {data.cohorts.length === 0 ? <EmptyChart>Retention appears once memberships have started.</EmptyChart> : <div className="space-y-3">
            <div className="grid grid-cols-[minmax(4.5rem,1fr)_repeat(4,minmax(2.75rem,0.8fr))] gap-1.5 text-center text-xs text-muted-foreground sm:gap-2">
              <span className="text-left">Started</span>{[30, 60, 90, 180].map(days => <span key={days}>{days} days</span>)}
              {data.cohorts.map(cohort => <CohortRow key={cohort.cohort} cohort={cohort} />)}
            </div>
            <p className="text-xs text-muted-foreground">— means that member group has not reached this milestone yet.</p>
          </div>}
        </ChartPanel>
        <ReportData><ReportTable title="Retention data" description="Share of members who started that month and were still members after 30, 60, 90 and 180 days." filename="drake-fitness-retention.csv" empty="Retention appears once memberships have started." rows={data.cohorts}
          columns={[
            { label: 'Started', value: row => formatStudio(`${row.cohort}-15T12:00:00Z`, { month: 'long', year: 'numeric' }), csv: row => row.cohort }, { label: 'Members', align: 'right', value: row => row.members },
            { label: '30 days', align: 'right', value: row => share(row.pct_30), csv: row => row.pct_30 }, { label: '60 days', align: 'right', value: row => share(row.pct_60), csv: row => row.pct_60 },
            { label: '90 days', align: 'right', value: row => share(row.pct_90), csv: row => row.pct_90 }, { label: '180 days', align: 'right', value: row => share(row.pct_180), csv: row => row.pct_180 },
          ]} /></ReportData>
      </>}
    </ReportState>
  );
}

function CohortRow({ cohort }: { cohort: Retention['cohorts'][number] }) {
  const values = [cohort.pct_30, cohort.pct_60, cohort.pct_90, cohort.pct_180];
  return <>
    <span className="flex min-h-11 items-center text-left text-xs font-medium sm:text-sm">{formatStudio(`${cohort.cohort}-15T12:00:00Z`, { month: 'short', year: '2-digit' })}<span className="ml-1 text-muted-foreground">({cohort.members})</span></span>
    {values.map((value, index) => <span key={index} aria-label={value == null ? `${[30, 60, 90, 180][index]} days: too early` : `${[30, 60, 90, 180][index]} days: ${value}% retained`} className={`flex min-h-11 items-center justify-center rounded-md text-xs font-semibold tabular-nums text-foreground sm:text-sm ${value == null ? 'bg-muted text-muted-foreground' : ''}`} style={value == null ? undefined : { backgroundColor: `hsl(var(--primary) / ${0.08 + (value / 100) * 0.28})` }}>{value == null ? '—' : `${value}%`}</span>)}
  </>;
}
