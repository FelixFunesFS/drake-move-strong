import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, ChevronRight, Monitor, Users } from 'lucide-react';
import { AttentionCenter } from '@/components/admin/AttentionCenter';
import { ReportState, Stat, useAdminReport, type ReportScope } from '@/components/admin/reports/shared';
import { RosterFlagChips } from '@/components/coach/RosterFlagChips';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { InfoTip } from '@/components/ui/info-tip';
import { useAttentionQueue, type PastDueMember } from '@/hooks/useAttentionQueue';
import { useRosterFlags } from '@/hooks/useRosterFlags';
import { centsToUsd } from '@/lib/reportingMetrics';
import { rosterPath } from '@/lib/sessionStaff';
import { getStripeEnvironment } from '@/lib/stripe';
import { formatClassTime, formatStudio } from '@/lib/studioTime';
import { formatStudioDate } from '@/lib/studioTime';
import { studioOverviewMode, type StudioBaseline } from '@/lib/studioOverview';

interface TodayClass { id: string; start_time: string; end_time: string; capacity: number; status: string; instructor: string; class_type: string; online: boolean; booked: number; checked_in: number; waitlist: number }
interface Today {
  studio_baseline?: StudioBaseline;
  classes: TodayClass[]; failed_messages: number; outstanding_cents: number; past_due: PastDueMember[];
  active_members: number; recurring_cents: number; collected_7d_cents: number; signups_7d: number; checkins_7d: number;
  recent_signups: { id: string; member: string; email: string; created_at: string; source: string }[];
}
function todayScope(): ReportScope {
  let environment: 'sandbox' | 'live' = 'live';
  try { environment = getStripeEnvironment(); } catch { /* live numbers when payments are not configured */ }
  const now = new Date();
  return { environment, from: new Date(now.getTime() - 86_400_000), to: now };
}

/** The admin home: what is happening today and what needs a person. */
export default function AdminDashboard() {
  const scope = useMemo(todayScope, []);
  const query = useAdminReport<Today>('today', scope);
  const data = query.data;
  const baseline = data?.studio_baseline;
  const overviewMode = studioOverviewMode(baseline);
  const attention = useAttentionQueue(data);
  const flags = useRosterFlags((data?.classes ?? []).filter(item => item.status !== 'cancelled').map(item => item.id));

  return (
    <>
      <SEO title="Today" description="Today's classes, items needing attention and key numbers." />
      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="font-hero text-3xl uppercase md:text-4xl">Today</h1>
            <p className="mt-1 text-muted-foreground">{formatStudio(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}{scope.environment === 'sandbox' ? ' · payment numbers are test mode' : ''}</p>
            {attention.ready && attention.total === 0 && <p role="status" className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-support-tide/12 px-2.5 py-1 text-xs font-medium text-tide"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-tide opacity-60 motion-reduce:hidden" /><span className="relative inline-flex h-2 w-2 rounded-full bg-tide" /></span>Studio all clear</p>}
          </div>

                <nav aria-label="Class and member navigation" className="flex flex-wrap gap-2 pt-2">
                  <Button asChild variant="outline" className="min-h-11"><Link to="/admin/schedule"><CalendarDays className="h-4 w-4" />Full schedule<ChevronRight className="h-4 w-4" /></Link></Button>
                  <Button asChild variant="outline" className="min-h-11"><Link to="/admin/members"><Users className="h-4 w-4" />Member directory<ChevronRight className="h-4 w-4" /></Link></Button>
                </nav>
        </div>
        <ReportState query={query}>
          {data && <>

            <AttentionCenter queue={attention} />
              <section aria-labelledby="today-classes" className="min-w-0 space-y-3">
                <h2 id="today-classes" className="font-hero text-xl uppercase">Today's classes ({data.classes.length})</h2>
                {data.classes.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">No classes are scheduled today.</p> : (
                  <ul className="divide-y divide-border/60 border-y border-border/60">
                    {data.classes.map(item => (
                      <li key={item.id}>
                        <Link to={rosterPath(item.id, item.start_time)} className="-mx-2 flex items-center gap-4 rounded-lg px-2 py-4 transition-[background-color,transform] duration-100 hover:bg-highlight/60 active:scale-[0.98]">
                          <div className="w-20 shrink-0 whitespace-nowrap text-xs font-medium tabular-nums sm:text-sm">{formatClassTime(item.start_time)}<span className="block font-normal text-muted-foreground">to {formatClassTime(item.end_time)}</span></div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 font-medium">{item.class_type}{item.online && <Badge variant="outline"><Monitor className="mr-1 h-3 w-3" />Zoom</Badge>}{item.status === 'cancelled' && <Badge variant="destructive">Cancelled</Badge>}</div>
                            <p className="text-sm text-muted-foreground">{item.instructor} · {item.booked} of {item.capacity} booked{item.waitlist ? ` · ${item.waitlist} waiting` : ''}{item.checked_in ? ` · ${item.checked_in} checked in` : ''}</p>
                            <RosterFlagChips flags={flags.data?.get(item.id)} className="mt-1.5" />
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}

              </section>
            <section aria-labelledby="studio-overview" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2"><h2 id="studio-overview" className="font-hero text-xl uppercase">Studio overview</h2><InfoTip label="About client totals" tip="People can hold more than one pass type, so these groups should not be added together. View current clients for individual pass details." /></div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="ghost" size="sm"><Link to="/admin/members">View current clients<ChevronRight className="h-4 w-4" /></Link></Button>
                <Button asChild variant="outline" size="sm"><Link to="/admin/reports">Studio Pulse<ChevronRight className="h-4 w-4" /></Link></Button>
              </div>
            </div>
            {overviewMode === 'snapshot' && baseline?.current && <div aria-label="PunchPass studio baseline" className="app-spotlight space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">As of {baseline.as_of ? formatStudioDate(baseline.as_of, { month: 'short', day: 'numeric', year: 'numeric' }) : 'export date'}</p>
                {baseline.week && baseline.month && <div aria-label="Completed visits" className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"><span><strong className="font-heading text-foreground">{baseline.week.visits}</strong> visits this week</span><span><strong className="font-heading text-foreground">{baseline.month.visits}</strong> this month</span></div>}
              </div>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Stat label="Active memberships" value={baseline.current.memberships} hint={baseline.current.prepaid ? `${baseline.current.prepaid} prepaid annual holders separately` : undefined} tip="Paid recurring subscriptions. Prepaid annual holders are separate, not included in this count." />
                <Stat label="Class-pack holders" value={baseline.current.packs} hint={baseline.current.specials ? <Link className="text-link underline underline-offset-4" to="/admin/members">Other passes ({baseline.current.specials})</Link> : undefined} tip="People with class packs; excludes membership-cycle passes." />
                <Stat label="Intro pass holders" value={baseline.current.intros} tip="People with current intro or trial passes." />
                <Stat label="Needs payment review" value={baseline.current.unpaid} tone={baseline.current.unpaid ? 'warn' : undefined} tip="Unpaid subscriptions, not counted as active paid memberships." />
              </div>
            </div>}
            {overviewMode === 'unavailable' && <p role="status" className="text-sm text-muted-foreground">Studio baseline unavailable. <Link className="text-link underline" to="/admin/reports">Open Studio Pulse to load or refresh the PunchPass exports.</Link></p>}
            {overviewMode === 'app' && <div className="app-spotlight space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Recurring subscriptions" value={data.active_members} tip="App subscriptions in active, past-due or paused status. Imported PunchPass subscriptions are not added." />
                <Stat label="Recurring / 4 weeks" value={centsToUsd(data.recurring_cents)} tip="What active memberships bill together in one 4-week cycle, before refunds or failed cards." />
              </div>
            </div>}
            </section>
            <details className="group space-y-3 border-y border-border/60 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-hero text-xl uppercase focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">App activity · last 7 days<ChevronRight className="h-5 w-5 shrink-0 transition-transform group-open:rotate-90" /></summary>
            <section aria-label="App activity" className="space-y-3">
              <div><p className="text-sm text-muted-foreground">{scope.environment === 'sandbox' ? 'Test payment mode. ' : ''}App accounts and check-ins only; PunchPass clients and attendance are separate.</p></div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
                <Stat label="App payments collected" value={centsToUsd(data.collected_7d_cents)} tip="Payments cleared in the selected app payment environment; excludes PunchPass collections." />
                <Stat label="New app accounts" value={data.signups_7d} tip="App accounts created in the last 7 days; not imported clients or pass purchases." />
                <Stat label="App check-ins" value={data.checkins_7d} tip="Attendance recorded in the app; excludes PunchPass attendance." />
              </div>
            </section>
                <section aria-labelledby="recent-signups" className="space-y-3">
                  <h2 id="recent-signups" className="font-hero text-xl uppercase">Newest app accounts</h2>
                  {data.recent_signups.length === 0 && <p className="text-sm text-muted-foreground">No app accounts yet. Imported clients are listed under Current clients.</p>}
                  <ul className="divide-y divide-border/60 border-y border-border/60">
                    {data.recent_signups.map(person => (
                      <li key={person.id}><Link to={`/admin/members/${person.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-4 text-sm transition-[background-color,transform] duration-100 hover:bg-highlight/60 active:scale-[0.98]">
                        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{person.member || person.email}</span><span className="block truncate text-muted-foreground">{formatStudio(person.created_at, { month: 'short', day: 'numeric' })} · from {person.source}</span></span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Link></li>
                    ))}
                  </ul>
                </section>
            </details>
          </>}
        </ReportState>
      </div>
    </>
  );
}
