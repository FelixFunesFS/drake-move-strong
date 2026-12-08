import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { introConversion, pct } from '@/lib/reportingMetrics';
import { formatClassTime, formatStudio, studioDateKey } from '@/lib/studioTime';
import { ChartPanel, EmptyChart, ReportDrilldown } from './Visuals';
import { CHART_TOOLTIP_STYLE } from './chartTheme';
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
        <ChartPanel title="2-Class Intro Experience" description="Follow new accounts from sign-up to paid membership. Percentages show progression from the previous step.">
          {steps[0].value === 0 ? <EmptyChart>No new accounts in this period.</EmptyChart> : <ol className="space-y-3" aria-label="Intro conversion steps">
            {steps.map((step, index) => {
              const previous = index === 0 ? step.value : steps[index - 1].value;
              const progression = index === 0 ? 100 : pct(step.value, previous);
              return <li key={step.label}>
                <div className="mb-1.5 flex items-start justify-between gap-3 text-sm"><span><span className="mr-2 text-muted-foreground">{index + 1}.</span>{step.label}</span><span className="shrink-0 text-right font-semibold tabular-nums">{step.value}<span className="ml-2 text-xs font-normal text-muted-foreground">{progression}%</span></span></div>
                <div className="h-9 overflow-hidden rounded-md bg-muted" aria-hidden><div className="h-full rounded-md bg-primary transition-[width] motion-reduce:transition-none" style={{ width: `${Math.max(4, pct(step.value, steps[0].value))}%` }} /></div>
              </li>;
            })}
          </ol>}
          <p className="mt-4 text-sm text-muted-foreground">People who signed up in the selected period, followed to today. Staff accounts are left out.</p>
        </ChartPanel>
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
interface SessionDetail { id: string; start_time: string; class_type: string; instructor: string; weekday: string; time: string; capacity: number; booked: number; attended: number; no_show: number }
interface Attendance { sessions: number; capacity: number; booked: number; attended: number; no_show: number; late_cancel: number; cancelled_sessions: number; waitlist_now: number; waitlist_promoted: number; groups: Group[]; session_details: SessionDetail[] }
const DIMENSIONS: { dim: Group['dim']; title: string; column: string; description: string }[] = [
  { dim: 'class_type', title: 'Class fill by format', column: 'Class', description: 'Compare which class formats fill their available spots.' },
  { dim: 'instructor', title: 'Class fill by instructor', column: 'Instructor', description: 'Compare booking demand across instructors.' },
  { dim: 'weekday', title: 'Class fill by day', column: 'Day', description: 'Find the strongest and quietest days of the week.' },
  { dim: 'time', title: 'Class fill by start time', column: 'Start time', description: 'Find the time slots members choose most often.' },
];
export function AttendancePanel({ scope }: { scope: ReportScope }) {
  const query = useAdminReport<Attendance>('attendance', scope);
  const [dimension, setDimension] = useState<Group['dim']>('time');
  const [selected, setSelected] = useState<(Group & { fill: number }) | null>(null);
  const data = query.data;
  const activeDimension = DIMENSIONS.find(item => item.dim === dimension)!;
  const groups = data?.groups.filter(group => group.dim === dimension).map(group => ({ ...group, fill: pct(group.booked, group.capacity) })) ?? [];
  const selectedSessions = selected && data ? data.session_details.filter(session => session[selected.dim] === selected.label) : [];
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
        <ChartPanel title={activeDimension.title} description={`${activeDimension.description} Select a bar to see the exact classes.`} action={<div className="w-full sm:w-48"><Label htmlFor="attendance-dimension" className="sr-only">Compare attendance by</Label><Select value={dimension} onValueChange={value => setDimension(value as Group['dim'])}><SelectTrigger id="attendance-dimension"><SelectValue /></SelectTrigger><SelectContent>{DIMENSIONS.map(item => <SelectItem key={item.dim} value={item.dim}>{item.column}</SelectItem>)}</SelectContent></Select></div>}>
          {groups.length === 0 ? <EmptyChart>No classes have run in this period.</EmptyChart> : <div className="w-full" style={{ height: Math.max(260, groups.length * 52) }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={groups} layout="vertical" margin={{ top: 4, right: 20, left: 0, bottom: 4 }} accessibilityLayer>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 3" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} tickLine={false} axisLine={false} />
                <YAxis type="category" dataKey="label" width={92} tick={{ fill: 'hsl(var(--foreground))', fontSize: 12 }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} formatter={(value, _name, item) => [`${value}% · ${item.payload.booked} of ${item.payload.capacity} spots`, 'Fill']} cursor={{ fill: 'hsl(var(--highlight) / 0.45)' }} />
                <Bar dataKey="fill" name="Fill" fill="hsl(var(--primary))" radius={[0, 5, 5, 0]} minPointSize={12} cursor="pointer" onClick={entry => setSelected(entry)} />
              </BarChart>
            </ResponsiveContainer>
          </div>}
        </ChartPanel>
        <ReportTable title={`${activeDimension.title} data`} filename={`drake-fitness-attendance-${dimension}.csv`} empty="No classes have run in this period." rows={groups}
          columns={[
            { label: activeDimension.column, value: row => row.label }, { label: 'Classes', align: 'right', value: row => row.sessions }, { label: 'Booked', align: 'right', value: row => row.booked },
            { label: 'Checked in', align: 'right', value: row => row.attended }, { label: 'No-shows', align: 'right', value: row => row.no_show },
            { label: 'Fill', align: 'right', value: row => `${row.fill}%`, csv: row => row.fill },
          ]} />
        <ReportDrilldown open={Boolean(selected)} onOpenChange={open => { if (!open) setSelected(null); }} title={selected?.label ?? 'Class details'} description={selected ? `${selected.fill}% average fill across ${selected.sessions} class${selected.sessions === 1 ? '' : 's'}. Open a class to view its roster and schedule.` : ''}>
          {selectedSessions.length === 0 ? <EmptyChart>No class details in this period.</EmptyChart> : <ul className="divide-y border-y">
            {selectedSessions.map(session => <li key={session.id}><Link to={`/coach/classes?date=${studioDateKey(session.start_time)}`} className="block py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium text-link">{session.class_type}</p><p className="mt-1 text-sm text-muted-foreground">{when(session.start_time)} · {session.instructor}</p></div><span className="shrink-0 font-hero text-xl">{pct(session.booked, session.capacity)}%</span></div>
              <p className="mt-2 text-sm">{session.booked} of {session.capacity} booked · {session.attended} checked in{session.no_show ? ` · ${session.no_show} no-show${session.no_show === 1 ? '' : 's'}` : ''}</p>
            </Link></li>)}
          </ul>}
        </ReportDrilldown>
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
