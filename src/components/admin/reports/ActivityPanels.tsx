import { introConversion, pct } from '@/lib/reportingMetrics';
import { formatStudio } from '@/lib/studioTime';
import { ReportState, ReportTable, Stat, StatGrid, useAdminReport, type ReportScope } from './shared';

const when = (value: string) => formatStudio(value, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

interface Funnel { target_pct: number; signups: number; intro: number; class1: number; class2: number; paid_from_intro: number; paid: number; by_source: { source: string; signups: number; intro: number; class1: number; class2: number; paid_from_intro: number; paid: number }[] }
export function FunnelPanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Funnel>('funnel', scope);
  const data = query.data;
  const conversion = data ? introConversion(data.paid_from_intro, data.intro, data.target_pct) : null;
  const steps = data ? [
    { label: 'New accounts', value: data.signups }, { label: 'Claimed the 2-class intro', value: data.intro },
    { label: 'Came to class 1', value: data.class1 }, { label: 'Came to class 2', value: data.class2 }, { label: 'Became a paying member', value: data.paid_from_intro },
  ] : [];
  return (
    <ReportState query={query}>
      {data && conversion && <>
        <StatGrid>
          <Stat label="Intro to paid" value={`${conversion.rate}%`} tone={data.intro === 0 ? undefined : conversion.onTarget ? 'good' : 'warn'} hint={`Target ${data.target_pct}% · ${data.paid_from_intro} of ${data.intro}`} />
          <Stat label="New accounts" value={data.signups} hint="Signed up in this period" />
          <Stat label="Showed up" value={`${pct(data.class1, data.intro)}%`} hint="Of intro members came to class 1" />
          <Stat label="Came back" value={`${pct(data.class2, data.class1)}%`} hint="Of class 1 attendees came to class 2" />
        </StatGrid>
        <section className="space-y-3">
          <h3 className="font-hero text-lg uppercase">Funnel</h3>
          <ol className="space-y-2 rounded-xl border bg-card p-4">
            {steps.map((step, index) => (
              <li key={step.label} className="grid grid-cols-[1fr_auto] items-center gap-3 text-sm sm:grid-cols-[14rem_1fr_auto]">
                <span>{index + 1}. {step.label}</span>
                <span className="hidden h-3 overflow-hidden rounded-full bg-muted sm:block" aria-hidden><span className="block h-full rounded-full bg-primary" style={{ width: `${Math.max(2, pct(step.value, Math.max(steps[0].value, 1)))}%` }} /></span>
                <span className="font-medium tabular-nums">{step.value}</span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground">People who signed up in the selected period, followed to today. Staff accounts are left out.</p>
        </section>
        <ReportTable title="By sign-up source" description="Where each new account came from (the campaign source on the link they used)." filename="drake-fitness-intro-funnel.csv" empty="No sign-ups in this period." rows={data.by_source}
          columns={[
            { label: 'Source', value: row => row.source }, { label: 'Accounts', align: 'right', value: row => row.signups }, { label: 'Intro', align: 'right', value: row => row.intro },
            { label: 'Class 1', align: 'right', value: row => row.class1 }, { label: 'Class 2', align: 'right', value: row => row.class2 }, { label: 'Paid', align: 'right', value: row => row.paid_from_intro },
            { label: 'Intro to paid', align: 'right', value: row => `${pct(row.paid_from_intro, row.intro)}%`, csv: row => pct(row.paid_from_intro, row.intro) },
          ]} />
      </>}
    </ReportState>
  );
}

interface Group { dim: 'class_type' | 'instructor' | 'weekday' | 'time'; label: string; sessions: number; capacity: number; booked: number; attended: number; no_show: number }
interface Attendance { sessions: number; capacity: number; booked: number; attended: number; no_show: number; late_cancel: number; cancelled_sessions: number; waitlist_now: number; waitlist_promoted: number; groups: Group[] }
const DIMENSIONS: { dim: Group['dim']; title: string; column: string }[] = [
  { dim: 'class_type', title: 'By class', column: 'Class' }, { dim: 'instructor', title: 'By instructor', column: 'Instructor' },
  { dim: 'weekday', title: 'By day of week', column: 'Day' }, { dim: 'time', title: 'By start time', column: 'Start time' },
];
export function AttendancePanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Attendance>('attendance', scope);
  const data = query.data;
  return (
    <ReportState query={query}>
      {data && <>
        <StatGrid>
          <Stat label="Average fill" value={`${pct(data.booked, data.capacity)}%`} hint={`${data.booked} bookings for ${data.capacity} spots`} />
          <Stat label="Check-ins" value={data.attended} hint={`${data.sessions} classes run · ${data.cancelled_sessions} cancelled`} />
          <Stat label="No-shows" value={`${pct(data.no_show, data.booked)}%`} hint={`${data.no_show} marked no-show · ${data.late_cancel} late cancels`} tone={pct(data.no_show, data.booked) >= 15 ? 'warn' : undefined} />
          <Stat label="Waitlist" value={data.waitlist_promoted} hint={`Booked from the waitlist · ${data.waitlist_now} waiting now`} />
        </StatGrid>
        <p className="text-sm text-muted-foreground">Classes that have already started in the selected period. No-show and late-cancel numbers are shown for information; no penalties are applied.</p>
        {DIMENSIONS.map(dimension => (
          <ReportTable key={dimension.dim} title={dimension.title} filename={`drake-fitness-attendance-${dimension.dim}.csv`} empty="No classes have run in this period." rows={data.groups.filter(group => group.dim === dimension.dim)}
            columns={[
              { label: dimension.column, value: row => row.label }, { label: 'Classes', align: 'right', value: row => row.sessions }, { label: 'Booked', align: 'right', value: row => row.booked },
              { label: 'Checked in', align: 'right', value: row => row.attended }, { label: 'No-shows', align: 'right', value: row => row.no_show },
              { label: 'Fill', align: 'right', value: row => `${pct(row.booked, row.capacity)}%`, csv: row => pct(row.booked, row.capacity) },
            ]} />
        ))}
      </>}
    </ReportState>
  );
}

interface Payroll {
  by_instructor: { instructor: string; classes: number; headcount: number; booked: number; covered_for_others: number }[];
  sessions: { start_time: string; class_type: string; online: boolean; instructor: string; original_instructor: string | null; booked: number; attended: number }[];
  substitutions: { start_time: string; class_type: string; scheduled_instructor: string; taught_by: string }[];
}
export function PayrollPanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Payroll>('payroll', scope);
  const data = query.data;
  return (
    <ReportState query={query}>
      {data && <>
        <p className="text-sm text-muted-foreground">Set the dates above to your pay period. Only classes that have taken place are counted; cancelled classes are left out.</p>
        <ReportTable title="Classes taught" filename="drake-fitness-payroll-summary.csv" empty="No classes have run in this period." rows={data.by_instructor}
          columns={[
            { label: 'Instructor', value: row => row.instructor }, { label: 'Classes taught', align: 'right', value: row => row.classes }, { label: 'Total check-ins', align: 'right', value: row => row.headcount },
            { label: 'Average per class', align: 'right', value: row => row.classes ? (row.headcount / row.classes).toFixed(1) : '0' }, { label: 'Covered for others', align: 'right', value: row => row.covered_for_others },
          ]} />
        <ReportTable title="Substitute log" description="Classes taught by someone other than the scheduled instructor." filename="drake-fitness-substitutes.csv" empty="No substitutions in this period." rows={data.substitutions}
          columns={[{ label: 'When', value: row => when(row.start_time) }, { label: 'Class', value: row => row.class_type }, { label: 'Scheduled', value: row => row.scheduled_instructor }, { label: 'Taught by', value: row => row.taught_by }]} />
        <ReportTable title="Class by class" filename="drake-fitness-payroll-classes.csv" empty="No classes have run in this period." rows={data.sessions}
          columns={[
            { label: 'When', value: row => when(row.start_time) }, { label: 'Class', value: row => row.class_type }, { label: 'Where', value: row => row.online ? 'Zoom' : 'Studio' },
            { label: 'Instructor', value: row => row.instructor }, { label: 'Booked', align: 'right', value: row => row.booked }, { label: 'Checked in', align: 'right', value: row => row.attended },
          ]} />
      </>}
    </ReportState>
  );
}
