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
import { DEFAULT_SNAPSHOT_PERIOD, SNAPSHOT_PERIODS, snapshotPeriodStart, snapshotMonthLabel, parseSnapshotCsv, SNAPSHOT_LABELS, type SnapshotKind, type SnapshotReport } from '@/lib/pulseSnapshot';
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
  const [period, setPeriod] = useState<string>(DEFAULT_SNAPSHOT_PERIOD);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [dimension, setDimension] = useState('slot');
  const [ranking, setRanking] = useState('high');
  const detailsRef = useRef<HTMLDivElement | null>(null);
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
      const from = snapshotPeriodStart(end, period);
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
  const pulse = data?.pulse;
  const trend = pulse?.trend ?? [];
  const groups = (pulse?.sessions ?? []).filter(row => row.dimension === dimension).sort((a, b) => ranking === 'low' ? a.average - b.average || b.sessions - a.sessions : b.average - a.average || b.sessions - a.sessions);
  const openDetails = (value: string, term = '') => { setSection(value); setSearch(term); setPage(0); requestAnimationFrame(() => detailsRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })); };
  const trendLabel = (key: string) => key.length === 7 ? snapshotMonthLabel(key) : formatStudioDate(key, { month: 'short', day: 'numeric' });
  const periodLabel = SNAPSHOT_PERIODS.find(([value]) => value === period)?.[1] ?? 'Attendance';
  const periodStart = data ? (period === 'all' ? data.stats.first_day : snapshotPeriodStart(data.as_of, period)) : null;
  const percent = (value: number | null) => value === null ? '—' : `${value.toFixed(1)}%`;
  const filter = <T extends { name: string; email: string }>(rows: T[]) => rows.filter(row => `${row.name} ${row.email}`.toLowerCase().includes(search.toLowerCase()));
  const membershipRows = (data?.memberships ?? []).filter(row => `${row.name} ${row.email} ${row.status} ${row.plan}`.toLowerCase().includes(search.toLowerCase()));
  const passSections = ['passes', 'intros', 'specials', 'prepaid'];
  const passRows = filter(data?.passes ?? []).filter(row => section === 'passes' ? row.kind === 'Class pack' && !/gift card/i.test(row.pass) : section === 'intros' ? row.kind === 'Legacy intro' : section === 'prepaid' ? row.kind === 'Prepaid annual' : section === 'specials' ? row.kind === 'Other / special' || /gift card/i.test(row.pass) : true);
  const peopleRows = filter(data?.people ?? []);
  const total = section === 'memberships' ? membershipRows.length : passSections.includes(section) ? passRows.length : peopleRows.length;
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
      <section className="space-y-3" aria-labelledby="snapshot-week">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="snapshot-week" className="font-hero text-xl uppercase">This week</h2><p className="text-sm text-muted-foreground">{date(snapshotPeriodStart(data.as_of, 'week'))} – {date(data.as_of)} · month to date below</p></div>
        <StatGrid>
          <Stat label="Completed visits" value={n(pulse?.week.visits ?? 0)} hint={`${n(pulse?.month.visits ?? 0)} this month`} />
          <Stat label="People attending" value={n(pulse?.week.people ?? 0)} hint={`${n(pulse?.month.people ?? 0)} this month · unique people`} />
          <Stat label="First recorded visits" value={n(pulse?.week.first_visits ?? 0)} hint={`${n(pulse?.month.first_visits ?? 0)} this month · not signup dates`} />
          <Stat label="Recorded classes" value={n(pulse?.week.sessions ?? 0)} hint={`${n(pulse?.month.sessions ?? 0)} this month · Studio + Zoom combined`} />
        </StatGrid>
      </section>
      <section className="space-y-3" aria-labelledby="snapshot-vitals">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="snapshot-vitals" className="font-hero text-xl uppercase">Current clients</h2><p className="text-sm text-muted-foreground">As of {date(data.as_of)} · independent of attendance period</p></div>
        <StatGrid>
          <Stat label="Active memberships" value={pulse?.current.memberships ?? stats.paid_subscriptions} hint="Paid recurring subscriptions" onClick={() => openDetails('memberships')} />
          <Stat label="Class-pack holders" value={pulse?.current.packs ?? '—'} hint="Unexpired packs with punches left · no cycle passes" onClick={() => openDetails('passes')} />
          <Stat label="Intro pass holders" value={pulse?.current.intros ?? '—'} hint="Free trial passes · source offer retained" onClick={() => openDetails('intros')} />
          <Stat label="Needs payment review" value={pulse?.current.unpaid ?? stats.unpaid_subscriptions} tone={stats.unpaid_subscriptions ? 'warn' : undefined} hint="Unpaid recurring membership" onClick={() => openDetails('memberships', 'UNPAID')} />
        </StatGrid>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b pb-4 text-sm"><Button variant="link" className="h-auto min-h-11 px-0" onClick={() => openDetails('prepaid')}>{pulse?.current.prepaid ?? 0} prepaid annual holders</Button><Button variant="link" className="h-auto min-h-11 px-0" onClick={() => openDetails('specials')}>{pulse?.current.specials ?? 0} other / special pass holders</Button><span className="text-muted-foreground">People may hold more than one type; these are not added together.</span></div>
      </section>
      <div ref={detailsRef} className="flex scroll-mt-24 flex-wrap items-end gap-4"><div className="w-full space-y-2 sm:w-56"><Label>View</Label><Select value={section} onValueChange={value => { setSection(value); setPage(0); setSearch(''); }}><SelectTrigger aria-label="Snapshot report"><SelectValue /></SelectTrigger><SelectContent>{[['overview','Overview'],['attendance','Class attendance'],['memberships','Memberships'],['passes','Class packs'],['prepaid','Prepaid annual'],['intros','Intro passes'],['specials','Other / special passes'],['history','Lifetime archive']].map(([value,label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
      {['overview','attendance'].includes(section) && <div className="w-full space-y-2 sm:w-56"><Label>Attendance period</Label><Select value={period} onValueChange={setPeriod}><SelectTrigger aria-label="Attendance period"><SelectValue /></SelectTrigger><SelectContent>{SNAPSHOT_PERIODS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>}</div>
      {['overview','attendance'].includes(section) && <>
        <section className="space-y-3 border-b pb-5" aria-labelledby="snapshot-period">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="snapshot-period" className="font-hero text-xl uppercase">{periodLabel} · attendance</h2><p className="text-sm text-muted-foreground">{date(periodStart)} – {date(data.as_of)}</p></div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div><p className="app-kicker">Completed visits</p><p className="font-hero text-2xl">{n(stats.attended)}</p><p className="text-sm text-muted-foreground">{n(stats.period_people)} unique attendees</p></div>
            <div><p className="app-kicker">Intro pass starts</p><p className="font-hero text-2xl">{pulse?.current.intro_starts ?? '—'}</p><p className="text-sm text-muted-foreground">Source activation date · all intro offers</p></div>
            <div><p className="app-kicker">Promo pass starts</p><p className="font-hero text-2xl">{pulse?.current.promo_starts ?? '—'}</p><p className="text-sm text-muted-foreground">Special offers · not paid conversions</p></div>
            <div><p className="app-kicker">Missed bookings</p><p className="font-hero text-2xl">{n(stats.no_shows)} no-shows</p><p className="text-sm text-muted-foreground">{n(stats.late_cancels)} late cancels · {percent(stats.late_cancel_rate)} of booking rows</p></div>
          </div>
        </section>
        <section className="space-y-4" aria-labelledby="snapshot-rhythms">
          <div><h2 id="snapshot-rhythms" className="font-hero text-xl uppercase">Where attendance is strongest</h2><p className="mt-1 text-sm text-muted-foreground">Average people per recorded class, not per calendar day. Matching Studio and Zoom sessions count once.</p></div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Compare</Label><Select value={dimension} onValueChange={setDimension}><SelectTrigger aria-label="Attendance breakdown"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="slot">Class, day & time</SelectItem><SelectItem value="class">By class</SelectItem><SelectItem value="weekday">By weekday</SelectItem><SelectItem value="time">By time</SelectItem></SelectContent></Select></div><div className="space-y-2"><Label>Order</Label><Select value={ranking} onValueChange={setRanking}><SelectTrigger aria-label="Attendance ranking"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="high">Highest average first</SelectItem><SelectItem value="low">Lowest average first</SelectItem></SelectContent></Select></div></div>
          <ReportTable title="Class attendance" description={`${periodLabel} · only slots represented in the export`} filename="punchpass-class-attendance.csv" empty="No recorded classes in this period." rows={groups} columns={[
            { label: 'Class / time', value: row => row.label, render: row => <div className="min-w-40"><p className="font-medium">{row.label}</p><p className="mt-1 text-xs text-muted-foreground">{date(row.first_day)} – {date(row.last_day)}</p><p className="mt-1 text-xs text-muted-foreground">{n(row.studio)} Studio · {n(row.zoom)} Zoom visits</p></div> },
            { label: 'Classes', value: row => row.sessions, align: 'right' },
            { label: 'Avg / class', value: row => row.average.toFixed(1), align: 'right' },
            { label: 'Visits', value: row => row.attended, align: 'right' },
          ]} />
          <p className="border-l-2 border-tide pl-3 text-sm text-muted-foreground">Missing days are not counted as empty classes. This attendance file omits sessions with no booking rows and cannot prove a class ran; averages are per recorded session, not scheduled-class fill rates. Small session counts need caution.{pulse?.excluded_session_rows ? ` ${pulse.excluded_session_rows} rows lack a usable class time and are excluded from session comparisons, not visit totals.` : ''}</p>
        </section>
        <ChartPanel title="Attendance trend" description={`${periodLabel} · completed visits, not schedule availability`}><div className="h-64 min-w-0">{trend.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={trend} accessibilityLayer margin={{ top: 8, right: 8, left: 0, bottom: 8 }}><CartesianGrid stroke="hsl(var(--border))" vertical={false} /><XAxis dataKey="key" tickFormatter={trendLabel} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} minTickGap={24} /><YAxis allowDecimals={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} width={42} /><Tooltip labelFormatter={value => trendLabel(String(value))} contentStyle={CHART_TOOLTIP_STYLE} /><Bar dataKey="attended" name="Completed visits" fill="hsl(var(--primary))" maxBarSize={48} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer> : <p className="py-8 text-sm text-muted-foreground">No recorded visits in this period.</p>}</div></ChartPanel>
      </>}
      {['memberships', ...passSections, 'history'].includes(section) && <>
        <Input aria-label="Search snapshot people" placeholder="Search name or email" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />
        {section === 'memberships' && <ReportTable title="Recurring memberships" description="Source status and period end only. Not activated in the app; prices are absent from the export." filename="punchpass-memberships.csv" empty="No matching memberships." rows={slice(membershipRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email}` }, { label: 'Membership', value: row => `${row.plan} · ${row.status} · Period ends ${date(row.renews)} · Started ${date(row.started)}` }]} />}
        {passSections.includes(section) && <ReportTable title={section === 'intros' ? 'Intro passes' : section === 'prepaid' ? 'Prepaid annual passes' : section === 'specials' ? 'Other / special passes' : 'Class packs'} description="Source records, including expired or exhausted passes. Summary counts include only eligible holders as of the export date; cycle passes are not class packs. Legacy three-class intros are not relabeled as two-class offers." filename="punchpass-passes.csv" empty="No matching passes." rows={slice(passRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email}` }, { label: 'Pass', value: row => `${row.pass} · ${row.kind} · ${row.punches === null ? 'Unlimited' : `${row.punches} punches`} · Expires ${date(row.expires_on)}${row.status ? ` · ${row.status}` : ''}` }]} />}
        {section === 'history' && <ReportTable title="Lifetime attendance" description={`${n(stats.lifetime_attended)} completed visits · first and last observed visits, not signup dates or subscription retention.`} filename="punchpass-people.csv" empty="No matching attendees." rows={slice(peopleRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email || 'No email in export'}` }, { label: 'History', value: row => `${row.classes} completed classes · First ${date(row.first_class)} · Last ${date(row.last_class)}` }]} />}
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{total} records · Page {page + 1} of {pages}</p><div className="flex gap-2"><Button variant="outline" disabled={page === 0} onClick={() => setPage(value => value - 1)}>Previous</Button><Button variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(value => value + 1)}>Next</Button></div></div>
      </>}
      <section className="border-t pt-4 text-sm text-muted-foreground"><h3 className="font-heading font-semibold text-foreground">Not available from these exports</h3><p className="mt-2">Actual recurring revenue, collected payments, refunds, outstanding dollar balances, payroll, capacity-based fill rates and historical subscription retention. Attendance “Revenue” is allocated class value, not a payment ledger. Legacy intro passes do not establish an intro-to-paid conversion rate.</p><p className="mt-2">A snapshot is not live activity. Memberships and passes show the export’s state; re-upload all three files at cutover.</p></section>
    </>}
  </div>;
}