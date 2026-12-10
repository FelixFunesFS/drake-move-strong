import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowLeft, ArrowUpRight, FileUp, LockKeyhole, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { DEFAULT_SNAPSHOT_PERIOD, SNAPSHOT_PERIODS, snapshotPeriodStart, snapshotMonthLabel, parseSnapshotCsv, SNAPSHOT_LABELS, type SnapshotKind, type SnapshotReport } from '@/lib/pulseSnapshot';
import { addDaysToKey, formatStudioDate, studioDateKey, studioToUtc } from '@/lib/studioTime';
import { ChartPanel, ReportDrilldown } from './Visuals';
import { ClassAttendanceChart } from './ClassAttendanceChart';
import { CHART_TOOLTIP_STYLE } from './chartTheme';
import { ReportTable, Stat } from './shared';
import { INTRO_PASS_SEGMENTS, introPassSegment, type IntroPassSegment } from '@/lib/introPassSegments';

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
  const [showTable, setShowTable] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [introSegment, setIntroSegment] = useState<IntroPassSegment>('all');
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
      return { ...(data as unknown as SnapshotReport), requestedPeriod: period };
    },
    placeholderData: previous => previous,
    staleTime: 60_000,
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
  const lastReport = useRef<(SnapshotReport & { requestedPeriod: string }) | null>(null);
  if (query.data) lastReport.current = query.data;
  const data = query.data ?? lastReport.current;
  const stats = data?.stats;
  const pulse = data?.pulse;
  const trend = pulse?.trend ?? [];
  const groups = (pulse?.sessions ?? []).filter(row => row.dimension === dimension).sort((a, b) => ranking === 'low' ? a.average - b.average || b.sessions - a.sessions : b.average - a.average || b.sessions - a.sessions);
  const openDetails = (value: string, term = '') => { setSection(value); setSearch(term); setPage(0); setIntroSegment('all'); };
  const trendLabel = (key: string) => key.length === 7 ? snapshotMonthLabel(key) : formatStudioDate(key, { month: 'short', day: 'numeric' });
  const displayedPeriod = data?.requestedPeriod ?? period;
  const periodLabel = SNAPSHOT_PERIODS.find(([value]) => value === displayedPeriod)?.[1] ?? 'Attendance';
  const periodStart = data ? (displayedPeriod === 'all' ? data.stats.first_day : snapshotPeriodStart(data.as_of, displayedPeriod)) : null;
  const filter = <T extends { name: string; email: string }>(rows: T[]) => rows.filter(row => `${row.name} ${row.email}`.toLowerCase().includes(search.toLowerCase()));
  const membershipRows = (data?.memberships ?? []).filter(row => `${row.name} ${row.email} ${row.status} ${row.plan}`.toLowerCase().includes(search.toLowerCase()));
  const passSections = ['passes', 'intros', 'specials', 'prepaid'];
  const allIntroRows = (data?.passes ?? []).filter(row => row.kind === 'Legacy intro');
  const passRows = filter(data?.passes ?? []).filter(row => section === 'passes' ? row.kind === 'Class pack' && !/gift card/i.test(row.pass) : section === 'intros' ? row.kind === 'Legacy intro' && (introSegment === 'all' || introPassSegment(row) === introSegment) : section === 'prepaid' ? row.kind === 'Prepaid annual' : section === 'specials' ? row.kind === 'Other / special' || /gift card/i.test(row.pass) : true);
  const peopleRows = filter(data?.people ?? []);
  const total = section === 'memberships' ? membershipRows.length : passSections.includes(section) ? passRows.length : peopleRows.length;
  const pages = Math.max(1, Math.ceil(total / 25));
  const slice = <T,>(rows: T[]) => rows.slice(page * 25, page * 25 + 25);
  return <div className="min-w-0 space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">Snapshot as of <span className="font-medium text-foreground">{data ? date(data.as_of) : 'Not loaded'}</span></p>
      <Button variant="ghost" onClick={() => setShowUpload(value => !value)} aria-expanded={showUpload}><FileUp className="h-4 w-4" />Replace CSV</Button>
    </div>
    {showUpload && <section className="space-y-4 border-b pb-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kinds.map(kind => <div className="min-w-0 space-y-2" key={kind}><Label>{SNAPSHOT_LABELS[kind]}</Label><input type="file" accept=".csv,text/csv" aria-label={SNAPSHOT_LABELS[kind]} className="hidden" ref={element => { fileRefs.current[kind] = element; }} onChange={event => setFiles(previous => ({ ...previous, [kind]: event.target.files?.[0] }))} /><Button variant="outline" className="w-full" onClick={() => fileRefs.current[kind]?.click()}><FileUp className="h-4 w-4" />Choose CSV</Button>{files[kind] && <p className="break-all text-xs text-muted-foreground">{files[kind]?.name}</p>}</div>)}
        <div className="space-y-2"><Label htmlFor="snapshot-date">Snapshot as of</Label><Input id="snapshot-date" type="date" value={asOf} max={studioDateKey(new Date())} onChange={event => setAsOf(event.target.value)} /></div>
      </div>
      <Button loading={saving} loadingText="Replacing…" disabled={saving || !asOf || kinds.some(kind => !files[kind])} onClick={replaceSnapshot}>Replace reporting data</Button>
    </section>}
    {query.error && data && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive"><p>Could not update. Showing the last loaded period.</p><Button variant="outline" onClick={() => query.refetch()}>Retry</Button></div>}
    {query.isLoading ? <p role="status">Loading PunchPass reports…</p> : query.error && !data ? <div role="alert" className="space-y-3 text-destructive"><p>Could not load the snapshot.</p><Button variant="outline" onClick={() => query.refetch()}><RefreshCw className="h-4 w-4" />Retry</Button></div> : !data || !stats ? <p className="text-muted-foreground">No reporting snapshot loaded.</p> : <>
      <section className="space-y-3" aria-labelledby="snapshot-vitals">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="snapshot-vitals" className="font-hero text-xl uppercase">Current clients</h2><p className="text-xs text-muted-foreground">As of {date(data.as_of)}</p></div>
        <div className="grid grid-cols-2 gap-3 text-foreground lg:grid-cols-4">
          {[
            { label: 'Active memberships', value: pulse?.current.memberships ?? stats.paid_subscriptions, section: 'memberships', hint: 'Paid recurring', extra: pulse?.current.prepaid ? `${pulse.current.prepaid} prepaid annual holders` : undefined, extraSection: 'prepaid' },
            { label: 'Class-pack holders', value: pulse?.current.packs ?? '—', section: 'passes', hint: 'Packs with classes left', extra: pulse?.current.specials ? `Other passes (${pulse.current.specials})` : undefined, extraSection: 'specials' },
            { label: 'Intro pass holders', value: pulse?.current.intros ?? '—', section: 'intros', hint: `${pulse?.current.intro_starts ?? '—'} source pass activations`, extra: pulse?.current.promo_starts ? `${pulse.current.promo_starts} promo pass activations` : undefined, extraSection: 'specials' },
            { label: 'Needs payment review', value: pulse?.current.unpaid ?? stats.unpaid_subscriptions, section: 'memberships', hint: 'Unpaid membership', term: 'UNPAID' },
          ].map(item => <div key={item.label} className="relative flex h-full min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-card before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:z-10 before:h-[3px] before:bg-tide/70">
          <Button variant="ghost" aria-label={`View details for ${item.label}`} onClick={() => openDetails(item.section, item.term)} className="h-auto min-h-36 min-w-0 flex-1 flex-col items-start justify-between gap-2 whitespace-normal rounded-none p-4 text-left normal-case tracking-normal">
            <span className="app-kicker flex w-full items-start justify-between gap-2 !tracking-[0.08em]"><span className="min-w-0">{item.label}</span><ArrowUpRight className="h-4 w-4 shrink-0 text-primary" /></span>
            <span className={`mt-1 font-hero text-3xl leading-tight ${item.term && item.value ? 'text-destructive' : ''}`}>{item.value}</span><span className="mt-1 text-sm font-normal text-muted-foreground">{item.hint}</span>
          </Button>
          {item.extra && item.extraSection && <Button variant="ghost" onClick={() => openDetails(item.extraSection)} className="h-auto min-h-11 justify-between gap-2 whitespace-normal rounded-none px-4 py-2 text-left text-sm font-normal normal-case tracking-normal">{item.extra}<ArrowUpRight className="h-3.5 w-3.5 shrink-0" /></Button>}
          </div>)}
        </div>
      </section>
      <div className="min-w-0 space-y-5" aria-busy={query.isFetching}>
        <section className="contents" aria-labelledby="snapshot-period">
          <div className="sticky top-[calc(4rem+env(safe-area-inset-top))] z-20 -mx-4 space-y-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-xl md:top-0" data-testid="floor-attendance-controls">
          <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="snapshot-period" className="font-hero text-xl uppercase">Floor attendance</h2><div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground"><p>{date(periodStart)} – {date(data.as_of)}</p><span role="status" aria-live="polite" className="inline-block min-w-20">{query.isFetching ? 'Updating…' : ''}</span></div></div>
          <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap" role="group" aria-label="Attendance period">
            {[['week', 'This week'], ['28', '28 days'], ['90', '90 days'], ['12m', '12 months']].map(([value, label]) => <Button key={value} variant="ghost" aria-pressed={period === value} onClick={() => setPeriod(value)} className={`min-h-11 px-3 normal-case tracking-normal ${period === value ? 'bg-highlight text-highlight-foreground' : 'bg-muted/40'}`}>{label}</Button>)}
            <div className="col-span-2 w-full sm:w-44"><Select value={period} onValueChange={setPeriod}><SelectTrigger aria-label="More attendance periods" className="min-h-11"><SelectValue /></SelectTrigger><SelectContent>{SNAPSHOT_PERIODS.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
          </div>
          </div>
          <div className="grid gap-6 pb-2 pt-6 sm:grid-cols-3 sm:gap-5" aria-label="Attendance summary">
            <Stat label="Total class check-ins" value={n(stats.attended)} hint={`${n(pulse?.month.visits ?? 0)} check-ins this month`} tip="Total completed class visits in the selected period. Each class someone attends counts as one check-in." />
            <Stat label="Unique attendees" value={n(stats.period_people)} hint={<>{n(pulse?.month.people ?? 0)} people this month{Boolean(pulse?.week.first_visits) && <span className="mt-1 block text-xs">{n(pulse?.week.first_visits ?? 0)} first recorded {pulse?.week.first_visits === 1 ? 'visitor' : 'visitors'} this week</span>}</>} tip="Different people attending in the selected period. Someone attending several classes counts once." />
            <Stat label="No-shows" value={n(stats.no_shows)} hint={`${n(stats.late_cancels)} late cancellations`} tip="No-show and late-cancellation records in the selected attendance period." />
          </div>
        </section>
        <ChartPanel title="Class attendance" description={`${periodLabel} · ${date(periodStart)} – ${date(data.as_of)} · Studio + Zoom combined`}>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-48 space-y-1"><Label>Compare</Label><Select value={dimension} onValueChange={setDimension}><SelectTrigger aria-label="Attendance breakdown"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="slot">Class, day & time</SelectItem><SelectItem value="class">By class</SelectItem><SelectItem value="weekday">By weekday</SelectItem><SelectItem value="time">By time</SelectItem></SelectContent></Select></div>
            <div className="min-w-0 flex-1 basis-48 space-y-1"><Label>Order</Label><Select value={ranking} onValueChange={setRanking}><SelectTrigger aria-label="Attendance ranking"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="high">Highest average first</SelectItem><SelectItem value="low">Lowest average first</SelectItem></SelectContent></Select></div>
          </div>
          <ClassAttendanceChart rows={groups} />
          <p className="mt-3 text-xs text-muted-foreground">Averages use recorded classes only; unscheduled days are not counted as zero. Compare averages alongside class counts.</p>
          <Button className="mt-3" variant="ghost" aria-expanded={showTable} onClick={() => setShowTable(value => !value)}>{showTable ? 'Hide data table' : 'Show data table & CSV'}</Button>
          {showTable && <ReportTable title="Attendance data" filename="punchpass-class-attendance.csv" empty="No recorded classes in this period." rows={groups} columns={[
            { label: 'Class / time', value: row => row.label, render: row => <div className="min-w-40"><p className="font-medium">{row.label}</p><p className="mt-1 text-xs text-muted-foreground">{date(row.first_day)} – {date(row.last_day)}</p><p className="mt-1 text-xs text-muted-foreground">{n(row.studio)} Studio · {n(row.zoom)} Zoom visits</p></div> },
            { label: 'Classes', value: row => row.sessions, align: 'right' },
            { label: 'Avg / class', value: row => row.average.toFixed(1), align: 'right' },
            { label: 'Visits', value: row => row.attended, align: 'right' },
          ]} />}
        </ChartPanel>
        <ChartPanel title="Attendance trend" description={`${periodLabel} · completed visits, not schedule availability`}><div className="h-64 min-w-0">{trend.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={trend} accessibilityLayer margin={{ top: 8, right: 8, left: 0, bottom: 8 }}><CartesianGrid stroke="hsl(var(--border))" vertical={false} /><XAxis dataKey="key" tickFormatter={trendLabel} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} minTickGap={24} /><YAxis allowDecimals={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} width={42} /><Tooltip labelFormatter={value => trendLabel(String(value))} contentStyle={CHART_TOOLTIP_STYLE} /><Bar dataKey="attended" name="Completed visits" isAnimationActive={false} fill="hsl(var(--primary))" maxBarSize={48} radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer> : <p className="py-8 text-sm text-muted-foreground">No recorded visits in this period.</p>}</div></ChartPanel>
      <ReportDrilldown open={section !== 'overview'} onOpenChange={open => { if (!open) setSection('overview'); }} title="Client details" description={`Current clients · as of ${date(data.as_of)}`}>
      <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><Button variant="ghost" onClick={() => { setSection('overview'); setSearch(''); setPage(0); }}><ArrowLeft />Back to attendance</Button><div className="w-full"><Select value={section} onValueChange={value => { setSection(value); setSearch(''); setPage(0); }}><SelectTrigger aria-label="Client list"><SelectValue /></SelectTrigger><SelectContent>{[['memberships','Memberships'],['passes','Class packs'],['prepaid','Prepaid annual'],['intros','Intro passes'],['specials','Other / special passes'],['history','Lifetime archive']].map(([value,label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div></div>
      {['memberships', ...passSections, 'history'].includes(section) && <>
        <Input aria-label="Search snapshot people" placeholder="Search name or email" value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} />
        {section === 'intros' && <div className="space-y-3">
          <div role="group" aria-label="Intro classes remaining" className="grid grid-cols-2 gap-2">
            {INTRO_PASS_SEGMENTS.map(([value, label]) => <Button key={value} variant="outline" aria-pressed={introSegment === value} className={`h-auto min-h-12 min-w-0 whitespace-normal text-left normal-case tracking-normal ${introSegment === value ? 'bg-highlight text-highlight-foreground' : ''}`} onClick={() => { setIntroSegment(value); setPage(0); }}>{label} · {allIntroRows.filter(row => value === 'all' || introPassSegment(row) === value).length}</Button>)}
          </div>
          <p className="text-sm text-muted-foreground">Counts are passes, not unique people. Remaining classes do not prove whether someone booked. Exhausted passes missing from the active export cannot be identified here.</p>
        </div>}
        {section === 'memberships' && <ReportTable title="Recurring memberships" description="Membership status and renewal dates." filename="punchpass-memberships.csv" empty="No matching memberships." rows={slice(membershipRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email}` }, { label: 'Membership', value: row => `${row.plan} · ${row.status} · Period ends ${date(row.renews)} · Started ${date(row.started)}` }]} />}
        {passSections.includes(section) && <ReportTable title={section === 'intros' ? 'Intro passes' : section === 'prepaid' ? 'Prepaid annual passes' : section === 'specials' ? 'Other / special passes' : 'Class packs'} description="Source pass names, remaining classes and expiry dates. Includes expired or exhausted records." filename="punchpass-passes.csv" empty="No matching passes." rows={slice(passRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email}` }, { label: 'Pass', value: row => `${row.pass} · ${row.kind} · ${row.punches === null ? 'Unlimited' : `${row.punches} punches`} · Expires ${date(row.expires_on)}${row.status ? ` · ${row.status}` : ''}` }]} />}
        {section === 'history' && <ReportTable title="Lifetime attendance" description={`${n(stats.lifetime_attended)} completed visits · first and last observed visits, not signup dates or subscription retention.`} filename="punchpass-people.csv" empty="No matching attendees." rows={slice(peopleRows)} columns={[{ label: 'Person', value: row => `${row.name} · ${row.email || 'No email in export'}` }, { label: 'History', value: row => `${row.classes} completed classes · First ${date(row.first_class)} · Last ${date(row.last_class)}` }]} />}
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{total} records · Page {page + 1} of {pages}</p><div className="flex gap-2"><Button variant="outline" disabled={page === 0} onClick={() => setPage(value => value - 1)}>Previous</Button><Button variant="outline" disabled={page + 1 >= pages} onClick={() => setPage(value => value + 1)}>Next</Button></div></div>
      </>}
      </div>
      </ReportDrilldown>
      </div>
      <details className="text-sm text-muted-foreground">
        <summary className="min-h-11 cursor-pointer py-3 font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Data notes & export limitations</summary>
        <div className="space-y-3 pb-4 pt-2">
          <p className="flex items-start gap-2"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />Reporting only. No accounts activated, charges created or messages sent.</p>
          <p>Periods end on {date(data.as_of)}, not today. This week starts Monday; days after the export date are not yet included. To see the preceding Saturday, choose 28 days or a longer period.</p>
          <p>Matching Studio and Zoom sessions count once. Missing days are not empty classes. Sessions without booking rows are absent; recorded-session averages are not scheduled-class fill rates. Small session counts need caution.{pulse?.excluded_session_rows ? ` ${pulse.excluded_session_rows} rows lack a usable class time and are excluded from session comparisons, not visit totals.` : ''}</p>
          <p>Current client types are independent of the attendance period and may overlap. Packs exclude membership cycle passes. Intro and promo starts use source activation dates, not paid conversions; legacy offer names are retained.</p>
          <p>Actual recurring revenue, payments, refunds, outstanding balances, payroll, capacity fill rates and historical subscription retention are unavailable. Attendance revenue is allocated class value, not collected payments.</p>
          <p>Re-upload all three files at cutover. <Button variant="link" className="h-auto min-h-11 px-0 normal-case tracking-normal" onClick={() => openDetails('history')}>View lifetime archive</Button></p>
        </div>
      </details>
    </>}
  </div>;
}
