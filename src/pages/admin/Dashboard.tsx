import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, CalendarDays, ChevronRight, ClipboardCheck, Monitor, Users } from 'lucide-react';
import { ReportState, Stat, useAdminReport, type ReportScope } from '@/components/admin/reports/shared';
import { SEO } from '@/components/SEO';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { supabase } from '@/integrations/supabase/client';
import { centsToUsd } from '@/lib/reportingMetrics';
import { getStripeEnvironment } from '@/lib/stripe';
import { formatClassTime, formatStudio } from '@/lib/studioTime';

interface TodayClass { id: string; start_time: string; end_time: string; capacity: number; status: string; instructor: string; class_type: string; online: boolean; booked: number; checked_in: number; waitlist: number }
interface Today {
  classes: TodayClass[]; hold_requests: number; consultation_requests: number; failed_messages: number; outstanding_cents: number;
  past_due: { user_id: string; member: string; email: string; since: string | null; plan: string }[];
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
  const deletions = useQuery({
    queryKey: ['admin-requests', 'deletion-count'],
    queryFn: async () => { const { count, error } = await supabase.from('account_requests').select('id', { count: 'exact', head: true }).eq('status', 'requested'); if (error) throw error; return count ?? 0; },
  });
  const attention = data ? [
    (deletions.data ?? 0) > 0 && { label: `${deletions.data} account deletion request${deletions.data === 1 ? '' : 's'} to complete within 30 days`, to: '/admin/billing-settings?tab=requests' },
    data.hold_requests > 0 && { label: `${data.hold_requests} membership hold request${data.hold_requests === 1 ? '' : 's'} to review`, to: '/admin/billing-settings?tab=requests' },
    data.consultation_requests > 0 && { label: `${data.consultation_requests} new consultation request${data.consultation_requests === 1 ? '' : 's'}`, to: '/admin/billing-settings?tab=requests' },
    ...data.past_due.map(member => ({ label: `${member.member || member.email}: payment past due${member.since ? ` since ${formatStudio(member.since, { month: 'short', day: 'numeric' })}` : ''}`, to: `/admin/members/${member.user_id}` })),
    data.outstanding_cents > 0 && { label: `${centsToUsd(data.outstanding_cents)} in unpaid invoices`, to: '/admin/reports?tab=revenue' },
    data.failed_messages > 0 && { label: `${data.failed_messages} email${data.failed_messages === 1 ? '' : 's'} failed to send in the last 2 days`, to: '/admin/messaging?tab=activity' },
  ].filter((item): item is { label: string; to: string } => Boolean(item)) : [];

  return (
    <>
      <SEO title="Today" description="Today's classes, items needing attention and key numbers." />
      <div className="space-y-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="font-hero text-3xl uppercase md:text-4xl">Today</h1>
            <p className="mt-1 text-muted-foreground">{formatStudio(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}{scope.environment === 'sandbox' ? ' · payment numbers are test mode' : ''}</p>
            {data && attention.length === 0 && <p role="status" className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-support-tide/12 px-2.5 py-1 text-xs font-medium text-tide"><span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-tide opacity-60 motion-reduce:hidden" /><span className="relative inline-flex h-2 w-2 rounded-full bg-tide" /></span>Studio all clear</p>}
          </div>
          <nav aria-label="Quick actions" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            <Button asChild variant="outline" className="col-span-2 min-h-11 sm:col-span-1"><Link to="/kiosk"><ClipboardCheck className="h-4 w-4" />Front desk check-in</Link></Button>
            <Button asChild variant="outline" className="min-h-11"><Link to="/admin/schedule"><CalendarDays className="h-4 w-4" />Schedule</Link></Button>
            <Button asChild variant="outline" className="min-h-11"><Link to="/admin/members"><Users className="h-4 w-4" />Members</Link></Button>
          </nav>
        </div>
        <ReportState query={query}>
          {data && <>

            <div className={attention.length > 0 ? "flex flex-col gap-6 xl:grid xl:grid-cols-[3fr_2fr]" : "space-y-5"}>
              <section aria-labelledby="today-classes" className="space-y-3">
                <h2 id="today-classes" className="font-hero text-xl uppercase">Today's classes ({data.classes.length})</h2>
                {data.classes.length === 0 ? <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">No classes are scheduled today.</p> : (
                  <ul className="divide-y divide-border/60 border-y border-border/60">
                    {data.classes.map(item => (
                      <li key={item.id}>
                        <Link to="/coach/classes" className="-mx-2 flex items-center gap-4 rounded-lg px-2 py-4 transition-[background-color,transform] duration-100 hover:bg-highlight/60 active:scale-[0.98]">
                          <div className="w-20 shrink-0 whitespace-nowrap text-xs font-medium tabular-nums sm:text-sm">{formatClassTime(item.start_time)}<span className="block font-normal text-muted-foreground">to {formatClassTime(item.end_time)}</span></div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 font-medium">{item.class_type}{item.online && <Badge variant="outline"><Monitor className="mr-1 h-3 w-3" />Zoom</Badge>}{item.status === 'cancelled' && <Badge variant="destructive">Cancelled</Badge>}</div>
                            <p className="text-sm text-muted-foreground">{item.instructor} · {item.booked} of {item.capacity} booked{item.waitlist ? ` · ${item.waitlist} waiting` : ''}{item.checked_in ? ` · ${item.checked_in} checked in` : ''}</p>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <div className="space-y-5 max-xl:-order-1">
                {attention.length > 0 && <section aria-labelledby="needs-attention" className="space-y-3 rounded-2xl border border-urgency/30 bg-urgency/[0.07] p-4 animate-fade-in">
                  <h2 id="needs-attention" className="flex items-center gap-2 font-hero text-xl uppercase text-urgency"><AlertTriangle className="h-5 w-5" />Needs attention ({attention.length})</h2>
                  <ul className="divide-y divide-urgency/15">
                    {attention.map(item => (
                      <li key={item.label}><Link to={item.to} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3.5 text-sm transition-[background-color,transform] duration-100 hover:bg-urgency/10 active:scale-[0.98]"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-urgency" /><span className="flex-1">{item.label}</span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" /></Link></li>
                    ))}
                  </ul>
                </section>}

              </div>
            </div>
            <Accordion type="single" collapsible><AccordionItem value="overview"><AccordionTrigger className="font-hero text-xl uppercase">Studio overview & new accounts</AccordionTrigger><AccordionContent className="space-y-6">            <div className="app-spotlight space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Active members" value={data.active_members} tip="Members with a paid, current membership right now. Holds and cancelled plans are not counted." />
                <Stat label="Recurring / 4 weeks" value={centsToUsd(data.recurring_cents)} tip="What active memberships bill together in one 4-week cycle, before refunds or failed cards." />
              </div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Last 7 days</p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
                <Stat label="Collected" value={centsToUsd(data.collected_7d_cents)} tip="Payments that actually cleared in the last 7 days, including class packs." />
                <Stat label="New sign-ups" value={data.signups_7d} tip="New accounts created in the last 7 days, whether or not they have bought anything yet." />
                <Stat label="Check-ins" value={data.checkins_7d} tip="Members marked as attended in the last 7 days, by a coach, the front desk or their own QR check-in." />
              </div>
            </div>
                <section aria-labelledby="recent-signups" className="space-y-3">
                  <h2 id="recent-signups" className="font-hero text-xl uppercase">Newest accounts</h2>
                  <ul className="divide-y divide-border/60 border-y border-border/60">
                    {data.recent_signups.map(person => (
                      <li key={person.id}><Link to={`/admin/members/${person.id}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-4 text-sm transition-[background-color,transform] duration-100 hover:bg-highlight/60 active:scale-[0.98]">
                        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{person.member || person.email}</span><span className="block truncate text-muted-foreground">{formatStudio(person.created_at, { month: 'short', day: 'numeric' })} · from {person.source}</span></span>
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                      </Link></li>
                    ))}
                  </ul>
                </section></AccordionContent></AccordionItem></Accordion>
          </>}
        </ReportState>
      </div>
    </>
  );
}
