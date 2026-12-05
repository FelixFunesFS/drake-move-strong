import { WithTip } from '@/components/ui/info-tip';
import { cn } from '@/lib/utils';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, CalendarPlus, CheckCircle2, ChevronRight, Circle, Dumbbell, LogOut, MapPin, Monitor, PlayCircle, QrCode, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/LazyAuthContext';
import { SEO } from '@/components/SEO';
import { ChallengeHomeCard } from '@/components/challenges/ChallengeHomeCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useBillingData } from '@/hooks/useBillingData';
import { useClassBooking } from '@/hooks/useClassBooking';
import { supabase } from '@/integrations/supabase/client';
import { bookingWithinWindow } from '@/lib/billingRules';
import { downloadClassIcs } from '@/lib/classCalendar';
import { STUDIO_ADDRESS, formatClassDay, formatClassRange, formatClassTime, formatStudio } from '@/lib/studioTime';

interface SessionRow {
  id: string;
  start_time: string;
  end_time: string;
  capacity: number;
  booked_count: number | null;
  instructor_name: string | null;
  classes: { is_online: boolean | null; location: string | null; class_types: { name: string } | null } | null;
}
interface UpcomingBooking { id: string; schedule_id: string; class_schedules: SessionRow }

const SESSION_FIELDS = 'id,start_time,end_time,capacity,booked_count,instructor_name,classes(is_online,location,class_types(name))';
const usd = (cents: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
const className = (session: SessionRow) => session.classes?.class_types?.name ?? 'Studio Class';
const place = (session: SessionRow) => session.classes?.is_online ? 'Zoom · link is in your confirmation email' : session.classes?.location || STUDIO_ADDRESS;

export default function MemberDashboard() {
  const { profile, user, signOut } = useAuth();
  const { data: billing } = useBillingData(user?.id);
  const { book, cancel, busyId } = useClassBooking();

  const home = useQuery({
    queryKey: ['member-home', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      const now = new Date();
      const [bookings, sessions, waiver] = await Promise.all([
        supabase.from('bookings').select(`id,schedule_id,class_schedules!inner(${SESSION_FIELDS})`).eq('user_id', user!.id).eq('status', 'confirmed').gte('class_schedules.start_time', now.toISOString()),
        supabase.from('class_schedules').select(SESSION_FIELDS).eq('status', 'scheduled').gte('start_time', now.toISOString()).lte('start_time', new Date(now.getTime() + 14 * 86_400_000).toISOString()).order('start_time').limit(40),
        supabase.rpc('has_signed_required_contracts', { _user_id: user!.id }),
      ]);
      for (const result of [bookings, sessions, waiver]) if (result.error) throw result.error;
      const upcoming = ((bookings.data ?? []) as unknown as UpcomingBooking[]).sort((a, b) => a.class_schedules.start_time.localeCompare(b.class_schedules.start_time));
      return { upcoming, sessions: (sessions.data ?? []) as unknown as SessionRow[], waiverSigned: Boolean(waiver.data) };
    },
  });

  // The Zoom link is private: it is only returned for a class this member is booked into.
  const joinOnline = async (scheduleId: string) => {
    const { data, error } = await supabase.rpc('class_join_link', { _schedule_id: scheduleId });
    if (error) { toast.error(error.message); return; }
    if (!data) { toast.info('The join link has not been added yet. Check your reminder email before class.'); return; }
    window.open(data, '_blank', 'noopener,noreferrer');
  };
  const membership = billing?.membership;
  const plan = membership?.membership_plans;
  const unlimited = Boolean(plan?.unlimited_classes) && ['active', 'past_due'].includes(membership?.status ?? '');
  const balanceDue = (billing?.invoices ?? []).filter(invoice => invoice.status === 'open').reduce((sum, invoice) => sum + Math.max(0, invoice.amount_due - invoice.amount_paid), 0);
  const renewal = membership?.billing_period_end
    ? `${membership.cancel_at_period_end || !membership.stripe_subscription_id ? 'Ends' : 'Renews'} ${formatStudio(membership.billing_period_end, { month: 'short', day: 'numeric' })}`
    : 'No plan yet';
  const next = home.data?.upcoming[0]?.class_schedules;
  const nextBooking = home.data?.upcoming[0];
  const bookedIds = new Set((home.data?.upcoming ?? []).map(booking => booking.schedule_id));
  const bookable = (home.data?.sessions ?? []).filter(session => !bookedIds.has(session.id) && bookingWithinWindow(new Date(session.start_time), new Date())).slice(0, 4);
  const hasCredits = unlimited || (billing?.balance ?? 0) > 0;
  const steps = [
    { done: Boolean(home.data?.waiverSigned), label: 'Sign your waiver', to: '/member/contracts' },
    { done: Boolean(membership), label: 'Claim your 2 free classes or pick a plan', to: '/member/billing' },
    { done: (home.data?.upcoming.length ?? 0) > 0, label: 'Book your first class', to: '/member/bookings' },
  ];
  const onboarding = home.data && billing && steps.some(step => !step.done) && !membership?.stripe_subscription_id;

  return (
    <>
      <SEO title="Member Home" description="Your next class, class credits and membership at Drake Fitness." canonical="https://www.drake.fitness/member/dashboard" />

        <div className="space-y-6">
          <header className="flex items-end justify-between gap-4">
            <div>
              <p className="text-sm text-muted-foreground">{formatStudio(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}</p>
              <h1 className="font-hero text-3xl uppercase md:text-4xl">Welcome{profile?.first_name ? `, ${profile.first_name}` : ''}</h1>
            </div>
            <WithTip tip="Sign out of your member account" side="left"><Button variant="ghost" size="icon" aria-label="Sign out" onClick={signOut} className="h-12 w-12 shrink-0 text-muted-foreground"><LogOut /></Button></WithTip>
          </header>

          {membership?.status === 'past_due' && (
            <Link to="/member/billing" role="alert" className="flex items-center gap-3 rounded-xl border border-destructive bg-destructive/15 p-4 text-sm">
              <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
              <span className="flex-1"><strong className="block">Payment needed{balanceDue > 0 ? ` · ${usd(balanceDue)} due` : ''}</strong>Update your card to keep booking classes.</span>
              <ChevronRight className="h-5 w-5 shrink-0" />
            </Link>
          )}
          {membership?.status === 'paused' && (
            <p role="status" className="rounded-xl border bg-muted p-4 text-sm">Your membership is on hold{membership.paused_until ? ` until ${formatStudio(membership.paused_until, { month: 'long', day: 'numeric' })}` : ''}. Billing and booking resume automatically.</p>
          )}

          <section aria-label="Membership status" className="grid grid-cols-3 gap-2 sm:gap-4">
            {[
              { label: 'Credits', value: !billing ? '—' : unlimited ? '∞' : String(billing.balance), hint: unlimited ? 'Unlimited classes' : 'Classes available', to: '/member/billing' },
              { label: 'Plan', value: plan?.name?.split(' / ')[0] ?? 'None', hint: renewal, to: '/member/billing' },
              { label: 'Balance due', value: usd(balanceDue), hint: balanceDue > 0 ? 'Tap to pay' : 'All paid up', to: '/member/billing' },
            ].map((tile, index) => (
              <Link key={tile.label} to={tile.to} title={`${tile.label}: open Membership & Billing`} className={cn('rounded-xl p-3 transition-[transform,box-shadow] hover:-translate-y-0.5 active:scale-[0.98] sm:p-4', index === 0 ? 'bg-primary text-primary-foreground shadow-[0_10px_24px_-10px_hsl(var(--primary)/0.6)]' : 'border bg-card text-foreground')}>
                <p className={cn('text-[11px] font-semibold uppercase tracking-wide sm:tracking-[0.12em]', index === 0 ? 'text-primary-foreground/80' : 'text-link')}>{tile.label}</p>
                <p className="mt-1 truncate font-hero text-2xl leading-tight sm:text-3xl">{tile.value}</p>
                <p className={cn('mt-1 truncate text-xs', index === 0 ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{tile.hint}</p>
              </Link>
            ))}
          </section>

          <section aria-labelledby="next-class" className="rounded-xl border border-l-4 border-l-accent bg-card p-5 text-foreground">
            <h2 id="next-class" className="app-kicker">Your next class</h2>
            {home.isLoading ? <Skeleton className="mt-3 h-16 w-full" /> : home.isError ? (
              <p role="alert" className="mt-2 text-sm text-destructive">We couldn't load your classes. Pull down to refresh or try again shortly.</p>
            ) : next && nextBooking ? (
              <>
                <p className="mt-2 font-hero text-2xl uppercase leading-tight">{className(next)}</p>
                <p className="mt-1 font-medium">{formatClassRange(next.start_time, next.end_time)}</p>
                <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                  {next.classes?.is_online ? <Monitor className="h-4 w-4 shrink-0" /> : <MapPin className="h-4 w-4 shrink-0" />}{place(next)}{next.instructor_name ? ` · with ${next.instructor_name}` : ''}
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {next.classes?.is_online && <Button variant="gold" onClick={() => joinOnline(next.id)}><Monitor className="h-4 w-4" />Join on Zoom</Button>}
                  <Button variant="outline" onClick={() => downloadClassIcs({ uid: nextBooking.id, title: `${className(next)} — Drake Fitness`, start: next.start_time, end: next.end_time, location: next.classes?.is_online ? 'Zoom (online)' : STUDIO_ADDRESS })}><CalendarPlus className="h-4 w-4" />Add to calendar</Button>
                  <Button variant="ghost" disabled={busyId === nextBooking.id} onClick={() => cancel(nextBooking.id)}>{busyId === nextBooking.id ? 'Cancelling…' : 'Cancel'}</Button>
                  {(home.data?.upcoming.length ?? 0) > 1 && <Button asChild variant="link"><Link to="/member/bookings">+{home.data!.upcoming.length - 1} more booked</Link></Button>}
                </div>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">Nothing booked yet — pick a class below and you're set in one tap.</p>
            )}
          </section>

          <ChallengeHomeCard />

          <section aria-labelledby="book-next" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 id="book-next" className="font-hero text-xl uppercase">Book your next class</h2>
              <Button asChild variant="link" className="px-0 text-link"><Link to="/member/bookings">All classes<ChevronRight className="h-4 w-4" /></Link></Button>
            </div>
            {home.isLoading ? <Skeleton className="h-40 w-full rounded-xl" /> : bookable.length === 0 ? (
              <p className="rounded-xl bg-card p-5 text-sm text-muted-foreground">No open classes in the next two weeks yet. <Link to="/member/bookings" className="underline">See the full list</Link>.</p>
            ) : (
              <ul className="divide-y divide-border overflow-hidden rounded-xl border bg-card text-foreground">
                {bookable.map(session => {
                  const left = Math.max(0, session.capacity - (session.booked_count ?? 0));
                  return (
                    <li key={session.id} className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2">
                      <div className="w-20 shrink-0 whitespace-nowrap text-center">
                        <p className="text-xs font-semibold uppercase tracking-wide text-link">{formatClassDay(session.start_time).split(',')[0]}</p>
                        <p className="font-hero text-lg leading-tight">{formatClassTime(session.start_time)}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{className(session)}</p>
                        <p className="truncate text-sm text-muted-foreground">{formatClassDay(session.start_time)} · {session.classes?.is_online ? 'Zoom' : 'Studio'}{session.instructor_name ? ` · ${session.instructor_name}` : ''} · {left === 0 ? 'Full' : `${left} left`}</p>
                      </div>
                      {hasCredits
                        ? <Button variant={left === 0 ? 'secondary' : 'default'} disabled={busyId === session.id} onClick={() => book(session.id)} aria-label={`${left === 0 ? 'Join waitlist for' : 'Book'} ${className(session)} ${formatClassDay(session.start_time)} ${formatClassTime(session.start_time)}`}>{busyId === session.id ? '…' : left === 0 ? 'Waitlist' : 'Book'}</Button>
                        : <Button asChild variant="outline"><Link to="/member/billing">Get credits</Link></Button>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {onboarding && (
            <section aria-labelledby="get-started" className="rounded-xl bg-card p-5 text-foreground">
              <h2 id="get-started" className="font-hero text-xl uppercase">Sign up and show up</h2>
              <ol className="mt-3 space-y-1">
                {steps.map(step => (
                  <li key={step.label}>
                    <Link to={step.to} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted">
                      {step.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" /> : <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />}
                      <span className={step.done ? 'text-muted-foreground line-through' : 'font-medium'}>{step.label}</span>
                      {!step.done && <ChevronRight className="ml-auto h-4 w-4" />}
                    </Link>
                  </li>
                ))}
              </ol>
            </section>
          )}

          <nav aria-label="Shortcuts" className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-4">
            {[
              { to: '/member/checkin', label: 'Check in', icon: QrCode },
              { to: '/member/workouts', label: 'Workouts', icon: Dumbbell },
              { to: '/member/videos', label: 'Videos', icon: PlayCircle },
              { to: '/member/challenges', label: 'Challenges', icon: Trophy },
            ].map(item => (
              <Link key={item.to} to={item.to} className="group flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border bg-card p-3 text-sm font-medium text-foreground transition-[transform,background-color] hover:-translate-y-0.5 hover:bg-highlight hover:text-highlight-foreground active:scale-[0.98]">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-highlight text-highlight-foreground transition-colors group-hover:bg-card"><item.icon className="h-5 w-5" /></span>{item.label}
              </Link>
            ))}
          </nav>
        </div>

    </>
  );
}
