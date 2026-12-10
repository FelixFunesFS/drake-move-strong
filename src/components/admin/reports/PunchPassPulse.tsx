import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileUp, LockKeyhole, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { parseSnapshotCsv, SNAPSHOT_LABELS, type SnapshotKind, type SnapshotReport } from '@/lib/pulseSnapshot';
import { addDaysToKey, formatStudioDate, studioDateKey, studioToUtc } from '@/lib/studioTime';
import { ChartPanel } from './Visuals';
import { CHART_TOOLTIP_STYLE } from './chartTheme';
import { ReportTable, Stat, StatGrid } from './shared';

const kinds: SnapshotKind[] = ['attendance', 'memberships', 'passes'];
const n = (value: number) => value.toLocaleString('en-US');
const date = (value: string | null) => value ? formatStudioDate(value, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Not supplied';

export default function PunchPassPulse() {
  const client = useQueryClient();
  const [section, setSection] = useState('overview');
  const [period, setPeriod] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [dimension, setDimension] = useState('class');
  const [showUpload, setShowUpload] = useState(false);
  const [files, setFiles] = useState<Partial<Record<SnapshotKind, File>>>({});
  const [asOf, setAsOf] = useState(studioDateKey(new Date()));
  const [saving, setSaving] = useState(false);
  const fileRefs = useRef<Partial<Record<SnapshotKind, HTMLInputElement | null>>>({});
  const query = useQuery({
    queryKey: ['punchpass-pulse', period],
    queryFn: async () => {
      const { data: snapshot, error: snapshotError } = await supabase.from('pulse_snapshot').select('payload').eq('id', 1).maybeSingle();
      if (snapshotError) throw snapshotError;
      if (!snapshot) return null;
      const end = (snapshot.payload as { as_of: string }).as_of;
      const from = period === 'year' ? `${end.slice(0, 4)}-01-01` : period === '28' ? addDaysToKey(end, -27) : '1950-01-01';
      const { data, error } = await supabase.rpc('admin_report', { _kind: 'punchpass', _environment: 'live', _from: studioToUtc(from, '00:00').toISOString(), _to: studioToUtc(addDaysToKey(end, 1), '00:00').toISOString() });
      if (error) throw error;
      return data as unknown as SnapshotReport;
    },
  });
  async function replaceSnapshot() {
    if (saving || kinds.some(kind => !files[kind])) return;
    setSaving(true);
    try {
      const payload: Record<string, unknown> = { as_of: asOf, files: {} };
      for (const kind of kinds) {
        const file = files[kind];
        if (!file) throw new Error('Choose all three exports.');
        payload[kind] = parseSnapshotCsv(kind, await file.text());
        (payload.files as Record<string, string>)[kind] = file.name;
      }
      const { error } = await supabase.rpc('admin_replace_pulse_snapshot', { _payload: payload as Json });
      if (error) throw error;
      await client.invalidateQueries({ queryKey: ['punchpass-pulse'] });
      setShowUpload(false); setFiles({}); setPage(0);
      toast.success('Reporting snapshot replaced. No accounts activated or messages queued.');
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Snapshot could not be replaced.'); }
    finally { setSaving(false); }
  }
  const data = query.data;
  const stats = data?.stats;
  const filter = <T extends { name: string; email: string }>(rows: T[]) => rows.filter(row => `${row.name} ${row.email}`.toLowerCase().includes(search.toLowerCase()));
  const membershipRows = filter(data?.memberships ?? []);
  const passRows = filter(data?.passes ?? []);
  const peopleRows = filter(data?.people ?? []);
  const total = section === 'memberships' ? membershipRows.length : section === 'passes' ? passRows.length : peopleRows.length;
  const pages = Math.max(1, Math.ceil(total / 25));
  const slice = <T,>(rows: T[]) => rows.slice(page * 25, page * 25 + 25);
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3 border-y py-4">
      <div><p className="font-heading font-semibold">PunchPass snapshot · {data ? date(data.as_of) : 'Not loaded'}</p><p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground"><LockKeyhole className="h-4 w-4 shrink-0" />Reporting only · no activation, charges or messages</p></div>
      <Button variant="outline" onClick={() => setShowUpload(value => !value)}><FileUp className="h-4 w-4" />Replace CSV snapshot</Button>
    </div>
    {showUpload && <section className="space-y-4 border-b pb-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kinds.map(kind => <div className="min-w-0 space-y-2" key={kind}><Label>{SNAPSHOT_LABELS[kind]}</Label><input type="file" accept=".csv,text/csv" aria-label={SNAPSHOT_LABELS[kind]} className="hidden" ref={element => { fileRefs.current[kind] = element; }} onChange={event => setFiles(previous => ({ ...previous, [kind]: event.target.files?.[0] }))} /><Button variant="outline" className="w-full" onClick={() => fileRefs.current[kind]?.click()}><FileUp className="h-4 w-4" />Choose CSV</Button>{files[kind] && <p className="break-all text-xs text-muted-foreground">{files[kind]?.name}</p>}</div>)}
        <div className="space-y-2"><Label htmlFor="snapshot-date">Snapshot as of</Label><Input id="snapshot-date" type="date" value={asOf} max={studioDateKey(new Date())} onChange={event => setAsOf(event.target.value)} /></div>
      </div>
      <Button loading={saving} loadingText="Replacing…" disabled={saving || !asOf || kinds.some(kind => !files[kind])} onClick={replaceSnapshot}>Replace reporting data</Button>
    </section>}
    {query.isLoading ? <p role="status">Loading PunchPass reports…</p> : query.error ? <div role="alert" className="space-y-3 text-destructive"><p>{query.error instanceof Error ? query.error.message : 'Could not load the snapshot.'}</p><Button variant="outline" onClick={() => query.refetch()}><RefreshCw className="h-4 w-4" />Retry</Button></div> : !data || !stats ? <p className="text-muted-foreground">No reporting snapshot loaded.</p> : <>
      <StatGrid><Stat label="Completed attendance" value={n(stats.lifetime_attended)} hint={`${date(stats.first_day)} – ${date(stats.last_day)}`} /><Stat label="People who attended" value={n(stats.unique_attendees)} hint="Distinct PunchPass customer IDs" /><Stat label="Recurring subscriptions" value={stats.subscriptions} hint={`${stats.paid_subscriptions} paid · ${stats.unpaid_subscriptions} needs review`} /><Stat label="Current pass holders" value={stats.pass_holders} hint={`${stats.passes} pass records · includes cycle passes`} /></StatGrid>
      <div className="flex flex-wrap items-end gap-4"><div className="w-full space-y-2 sm:w-56"><Label>Report</Label><Select value={section} onValueChange={value => { setSection(value); setPage(0); setSearch(''); }}><SelectTrigger aria-label="Snapshot report"><SelectValue /></SelectTrigger><SelectContent>{[['overview','Overview'],['attendance','Attendance'],['memberships','Memberships'],['passes','Passes'],['history','People & history']].map(([value,label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
      {['overview','attendance'].includes(section) && <div className="w-full space-y-2 sm:w-56"><Label>Attendance period</Label><Select value={period} onValueChange={setPeriod}><SelectTrigger aria-label="Attendance period"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All exported history</SelectItem><SelectItem value="year">Snapshot year to date</SelectItem><SelectItem value="28">Last 28 snapshot days</SelectItem></SelectContent></Select></div>}</div>
      {['overview','attendance'].includes(section) && <>
        <StatGrid><Stat label="Period attendance" value={n(stats.attended)} hint={`${n(stats.period_people)} people`} /><Stat label="No-shows" value={n(stats.no_shows)} hint="Export flag; not a fee" /><Stat label="Late cancellations" value={n(stats.late_cancels)} hint="Export flag; not a fee" /><Stat label="Export rows" value={n(stats.attendance_rows)} hint="All outcomes, including missing emails" /></StatGrid>
        <ChartPanel title="Attendance by month" description="Completed visits, excluding no-shows and late cancellations."><div className="h-72 min-w-0"><ResponsiveContainer width="100%" height="100%"><BarChart data={data.monthly} accessibilityLayer><CartesianGrid stroke="hsl(var(--border))" vertical={false} /><XAxis dataKey="month" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} minTickGap={32} /><YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} width={42} /><Tooltip contentStyle={CHART_TOOLTIP_STYLE} /><Bar dataKey="attended" name="Completed visits" fill="hsl(var(--primary))" /></BarChart></ResponsiveContainer></div></ChartPanel>
        <div className="max-w-64"><Select value={dimension} onValueChange={setDimension}><SelectTrigger aria-label="Attendance breakdown"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="class">By class</SelectItem><SelectItem value="instructor">By instructor</SelectItem><SelectItem value="weekday">By weekday</SelectItem><SelectItem value="time">By class time</SelectItem></SelectContent></Select></div>
        <ReportTable title="Attendance breakdown" filename="punchpass-attendance.csv" empty="No visits in this period." rows={data.groups.filter(row => row.dimension === dimension)} columns={[{ label: 'Group', value: row => row.label }, { label: 'Completed', value: row => row.attended, align: 'right' }, { label: 'No-show', value: row => row.no_shows, align: 'right' }, { label: 'Late cancel', value: row => row.late_cancels, align: 'right' }]} />
      </>}
      {section === 'overview' && <ReportTable title="Membership mix" filename="punchpass-plan-mix.csv" empty="No memberships supplied." rows={data.plans} columns={[{ label: 'Source plan', value: row => row.plan }, { label: 'Paid', value: row => row.paid, align: 'right' }, { label: 'Needs review', value: row => row.needs_review, align: 'right' }]} />}
      {['memberships','passes','history'].includes(section) && <>
        <Input aria-label="Search snapshot people" placeholder="Search name or email" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />
        {section === 'memberships' && <ReportTable title="Recurring memberships" description="Source status and period end only. Not activated in the app; prices are absent from the export." filename="punchpass-memberships.csv" empty="No matching memberships." rows={slice(membershipRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email}` }, { label: 'Membership', value: row => `${row.plan} · ${row.status} · Period ends ${date(row.renews)} · Started ${date(row.started)}` }]} />}
        {section === 'passes' && <ReportTable title="Current pass records" description="Includes legacy intros, specials and membership-cycle passes. These are not additional subscriptions or transferred credits." filename="punchpass-passes.csv" empty="No matching passes." rows={slice(passRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email}` }, { label: 'Pass', value: row => `${row.pass} · ${row.kind} · ${row.punches === null ? 'Unlimited' : `${row.punches} punches`} · Expires ${date(row.expires_on)}${row.status ? ` · ${row.status}` : ''}` }]} />}
        {section === 'history' && <ReportTable title="Lifetime attendance" description="First and last observed visits, not signup dates or subscription retention." filename="punchpass-people.csv" empty="No matching attendees." rows={slice(peopleRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email || 'No email in export'}` }, { label: 'History', value: row => `${row.classes} completed classes · First ${date(row.first_class)} · Last ${date(row.last_class)}` }]} />}
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{total} records · Page {page + 1} of {pages}</p><div className="flex gap-2"><Button variant="outline" disabled={page === 0} onClick={() => setPage(value => value - 1)}>Previous</Button><Button variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(value => value + 1)}>Next</Button></div></div>
      </>}
      <section className="border-t pt-4 text-sm text-muted-foreground"><h3 className="font-heading font-semibold text-foreground">Not available from these exports</h3><p className="mt-2">Actual recurring revenue, collected payments, refunds, outstanding dollar balances, payroll, capacity-based fill rates and historical subscription retention. Attendance “Revenue” is allocated class value, not a payment ledger. Legacy intro passes do not establish an intro-to-paid conversion rate.</p><p className="mt-2">A snapshot is not live activity. Memberships and passes show the export’s state; re-upload all three files at cutover.</p></section>
    </>}
  </div>;
}