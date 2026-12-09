import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, CheckCircle2, ChevronRight, Circle, Dumbbell, LogOut, PlayCircle, QrCode, Trophy } from 'lucide-react';
import { useAuth } from '@/contexts/LazyAuthContext';
import { SEO } from '@/components/SEO';
import { ChallengeHomeCard } from '@/components/challenges/ChallengeHomeCard';
import { AttendanceProgress } from '@/components/member/AttendanceProgress';
import { NextClassHero } from '@/components/member/NextClassHero';
import { Button } from '@/components/ui/button';
import { WithTip } from '@/components/ui/info-tip';
import { Skeleton } from '@/components/ui/skeleton';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { useBillingData } from '@/hooks/useBillingData';
import { useClassBooking } from '@/hooks/useClassBooking';
import { usd } from '@/hooks/useMemberBilling';
import { supabase } from '@/integrations/supabase/client';
import { bookingWithinWindow } from '@/lib/billingRules';
import { sessionName, spotsLeft, type SessionRow, type UpcomingBooking } from '@/lib/memberSessions';
import { formatClassDay, formatClassTime, formatStudio } from '@/lib/studioTime';
import { cn } from '@/lib/utils';

const SESSION_FIELDS = 'id,start_time,end_time,capacity,booked_count,instructor_name,classes(is_online,location,class_types(name))';
const SHORTCUTS = [
  { to: '/member/checkin', label: 'Check in', icon: QrCode },
  { to: '/member/workouts', label: 'Workouts', icon: Dumbbell },
  { to: '/member/videos', label: 'Videos', icon: PlayCircle },
  { to: '/member/challenges', label: 'Challenges', icon: Trophy },
];

export default function MemberDashboard() {
  const { profile, user, signOut } = useAuth();
  const { data: billing } = useBillingData(user?.id);
  const { book, cancel, busyId } = useClassBooking();

  const home = useQuery({
    queryKey: ['member-home', user?.id],
    enabled: Boolean(user?.id),
    queryFn: async () => {
      if (!user) return { upcoming: [], sessions: [], waiverSigned: false };
      const now = new Date();
      const [bookings, sessions, waiver] = await Promise.all([
        supabase.from('bookings').select(`id,schedule_id,class_schedules!inner(${SESSION_FIELDS})`).eq('user_id', user.id).eq('status', 'confirmed').gte('class_schedules.end_time', now.toISOString()),
        supabase.from('class_schedules').select(SESSION_FIELDS).eq('status', 'scheduled').gte('start_time', now.toISOString()).lte('start_time', new Date(now.getTime() + 14 * 86_400_000).toISOString()).order('start_time').limit(40),
        supabase.rpc('has_signed_required_contracts', { _user_id: user.id }),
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
  const upcoming = home.data?.upcoming ?? [];
  const nextBooking = upcoming[0];
  const bookedIds = new Set(upcoming.map(booking => booking.schedule_id));
  const open = (home.data?.sessions ?? []).filter(session => !bookedIds.has(session.id) && bookingWithinWindow(new Date(session.start_time), new Date()));
  // With nothing booked, the first open class becomes the hero and the list offers the times after it.
  const suggestion = nextBooking ? undefined : open[0];
  const others = (suggestion ? open.slice(1) : open).slice(0, 4);
  const hasCredits = unlimited || (billing?.balance ?? 0) > 0;
  const steps = [
    { done: Boolean(home.data?.waiverSigned), label: 'Sign your waiver', to: '/member/contracts' },
    { done: Boolean(membership), label: 'Claim your 2 free classes or pick a plan', to: '/member/billing' },
    { done: upcoming.length > 0, label: 'Book your first class', to: '/member/bookings' },
  ];
  const onboarding = home.data && billing && steps.some(step => !step.done) && !membership?.stripe_subscription_id;

  return (
    <>
      <SEO title="Member Home" description="Your next class, class credits and membership at Drake Fitness." canonical="https://www.drake.fitness/member/dashboard" />
      <div className="space-y-6">
        <header className="flex items-end justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted-foreground">{formatStudio(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
              <h1 className="min-w-0 break-words font-hero text-2xl uppercase sm:text-3xl md:text-4xl">Welcome{profile?.first_name ? `, ${profile.first_name}` : ''}</h1>
              <Button asChild variant="ghost" className="h-11 shrink-0 rounded-full bg-highlight px-3 text-xs normal-case tracking-normal text-highlight-foreground tabular-nums">
                <Link to="/member/billing" aria-label="View credits and membership billing">
                  {!billing ? 'Credits —' : unlimited ? 'Unlimited' : `${billing.balance} ${billing.balance === 1 ? 'credit' : 'credits'}`}
                </Link>
              </Button>
            </div>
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

        <NextClassHero
          loading={home.isLoading} failed={home.isError} booking={nextBooking} moreBooked={Math.max(0, upcoming.length - 1)}
          suggestion={suggestion} hasCredits={hasCredits} busyId={busyId} onBook={book} onCancel={cancel} onJoin={joinOnline}
        />

        <AttendanceProgress />

        {(home.isLoading || others.length > 0) && (
          <section aria-labelledby="book-next" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-x-2">
              <h2 id="book-next" className="font-hero text-xl uppercase">{nextBooking ? 'Book another class' : 'More times'}</h2>
              <Button asChild variant="link" className="px-0 text-link"><Link to="/member/bookings">All classes<ChevronRight className="h-4 w-4" /></Link></Button>
            </div>
            {home.isLoading ? <Skeleton className="h-40 w-full rounded-xl" /> : (
              <ul className="divide-y divide-border/60 border-y border-border/60">
                {others.map(session => {
                  const left = spotsLeft(session);
                  return (
                    <li key={session.id} className="flex items-center gap-3 py-4">
                      <div className="w-16 shrink-0 whitespace-nowrap text-center">
                        <p className="text-xs font-semibold uppercase tracking-wide text-link">{formatClassDay(session.start_time).split(',')[0]}</p>
                        <p className="font-hero text-lg leading-tight tabular-nums">{formatClassTime(session.start_time)}</p>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{sessionName(session)}</p>
                        <p className="truncate text-sm text-muted-foreground">{session.classes?.is_online ? 'Zoom' : 'Studio'}{session.instructor_name ? ` · ${session.instructor_name}` : ''}</p>
                        <p className={cn('text-xs font-medium', left === 0 ? 'text-muted-foreground' : 'text-link')}>{left === 0 ? 'Full · waitlist open' : `${left} ${left === 1 ? 'spot' : 'spots'} left`}</p>
                      </div>
                      {hasCredits
                        ? <Button variant={left === 0 ? 'secondary' : 'default'} disabled={Boolean(busyId)} loading={busyId === session.id} loadingText={left === 0 ? 'Joining…' : 'Booking…'} onClick={() => book(session.id)} aria-label={`${left === 0 ? 'Join waitlist for' : 'Book'} ${sessionName(session)} ${formatClassDay(session.start_time)} ${formatClassTime(session.start_time)}`}>{left === 0 ? 'Waitlist' : 'Book'}</Button>
                        : <Button asChild variant="outline"><Link to="/member/billing">Get credits</Link></Button>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        <ChallengeHomeCard />

        {onboarding && (
          <Accordion type="single" collapsible>
            <AccordionItem value="getting-started">
              <AccordionTrigger className="gap-3 text-left"><span className="font-hero text-xl uppercase">Sign up and show up</span><span className="ml-auto shrink-0 text-xs font-medium tabular-nums text-muted-foreground">{steps.filter(step => step.done).length}/{steps.length}</span></AccordionTrigger>
              <AccordionContent>
                <ol className="space-y-1">
                  {steps.map(step => <li key={step.label}><Link to={step.to} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-sm hover:bg-muted">
                    {step.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-primary" /> : <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />}
                    <span className={step.done ? 'text-muted-foreground line-through' : 'font-medium'}>{step.label}</span>
                    {!step.done && <ChevronRight className="ml-auto h-4 w-4 shrink-0" />}
                  </Link></li>)}
                </ol>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        )}

        <nav aria-label="Shortcuts" className="grid grid-cols-4 gap-1 border-t border-border/60 pt-4">
          {SHORTCUTS.map(item => (
            <Link key={item.to} to={item.to} className="group flex min-h-20 min-w-0 flex-col items-center justify-center gap-2 rounded-xl px-1 py-2 text-center text-xs font-medium transition-[background-color,transform] duration-100 hover:bg-highlight sm:text-sm">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-highlight text-highlight-foreground transition-transform group-hover:-translate-y-0.5"><item.icon className="h-5 w-5" /></span>{item.label}
            </Link>
          ))}
        </nav>
      </div>
    </>
  );
}
