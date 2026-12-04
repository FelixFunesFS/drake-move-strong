import { Suspense, useEffect } from 'react';
import { Link, useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { LayoutDashboard, Calendar, User, PlayCircle, FileText, Dumbbell, CreditCard, MoreHorizontal, ArrowUpRight, ChevronRight } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle, DrawerDescription, DrawerTrigger, DrawerClose } from '@/components/ui/drawer';
import AppInstall from './AppInstall';
import OfflineNotice from '@/components/OfflineNotice';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { readAttribution } from '@/lib/attribution';
import { flushQueuedMessages } from '@/lib/messagingClient';
import { transferNeedsCard, useMemberTransfer } from '@/hooks/useMemberTransfer';
import { getStripeEnvironment } from '@/lib/stripe';
import { formatStudio, studioDateKey } from '@/lib/studioTime';
import { prefetchCoreMemberTabs, prefetchMemberTab } from './memberTabPrefetch';
import { AppThemeProvider } from '@/components/theme/AppThemeProvider';
import { AppearanceControl } from '@/components/theme/AppearanceControl';
import logo from '@/assets/drake-fitness-logo2.png';

const navItems = [
  { href: '/member/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/member/billing', label: 'Membership & Billing', icon: CreditCard },
  { href: '/member/bookings', label: 'Classes & Bookings', icon: Calendar },
  { href: '/member/workouts', label: 'Workouts', icon: Dumbbell },
  { href: '/member/videos', label: 'Videos', icon: PlayCircle },
  { href: '/member/contracts', label: 'Contracts', icon: FileText },
  { href: '/member/profile', label: 'Profile', icon: User },
];

function MemberRouteSkeleton() {
  return (
    <div className="min-h-[45vh] space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading your next screen…</span>
      <div className="space-y-3">
        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
        <div className="h-9 w-64 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map(item => <div key={item} className="h-24 animate-pulse rounded-xl bg-muted/70" />)}
      </div>
      <div className="h-36 animate-pulse rounded-xl bg-muted/70" />
    </div>
  );
}

export default function MemberLayout() {
  const location = useLocation();
  const outlet = useOutlet();
  const reducedMotion = useReducedMotion();
  const { user, isAdmin, isCoach } = useAuth();

  useEffect(() => {
    const warmTabs = () => prefetchCoreMemberTabs();
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warmTabs, { timeout: 1800 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warmTabs, 300);
    return () => window.clearTimeout(id);
  }, []);

  // Once per browser session: record where a new member came from and start their welcome emails.
  useEffect(() => {
    if (!user) return;
    const flag = `drake_signup_registered:${user.id}`;
    try { if (sessionStorage.getItem(flag)) return; sessionStorage.setItem(flag, '1'); } catch { return; }
    void supabase.rpc('register_signup', { _attribution: readAttribution() }).then(({ data }) => { if ((data as { enrolled?: boolean } | null)?.enrolled) flushQueuedMessages(); });
  }, [user]);
  const queryClient = useQueryClient();
  const transfer = useMemberTransfer(user?.id);
  // Once per browser session: a PunchPass member who signs in with their confirmed email gets their classes and plan carried over.
  useEffect(() => {
    if (!user) return;
    let environment: 'sandbox' | 'live';
    try { environment = getStripeEnvironment(); } catch { return; }
    const flag = `drake_transfer_checked:${user.id}`;
    try { if (sessionStorage.getItem(flag)) return; sessionStorage.setItem(flag, '1'); } catch { return; }
    void supabase.rpc('claim_member_import', { _environment: environment }).then(({ data }) => {
      const result = data as { claimed?: boolean; credits?: number } | null;
      if (!result?.claimed) return;
      flushQueuedMessages();
      void queryClient.invalidateQueries();
      toast.success('Welcome over from PunchPass', {
        description: result.credits ? `Your ${result.credits} remaining class${result.credits === 1 ? ' is' : 'es are'} in your account.` : 'Your membership details are in Membership & Billing.',
      });
    });
  }, [user, queryClient]);
  const renewal = transfer.data?.next_billing_date ?? null;
  const showTransferBanner = transferNeedsCard(transfer.data) && !location.pathname.startsWith('/member/billing');
  const active = (href: string) => location.pathname === href || location.pathname.startsWith(`${href}/`);
  const dockItems = [navItems[0], navItems[2], navItems[3], navItems[1], navItems[6]];
  const dockLabels = ['Home', 'Classes', 'Workouts', 'Billing', 'Profile'];
  const warm = (href: string) => () => { void prefetchMemberTab(href); };

  return (
    <AppThemeProvider>
      <MotionConfig reducedMotion="user">
      <div className="member-shell min-h-dvh bg-background text-foreground overscroll-y-contain">
        <a href="#member-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-accent focus:text-accent-foreground focus:p-3">Skip to content</a>
        <header className="member-topbar sticky top-0 z-40 flex min-h-20 items-center justify-between gap-3 border-b bg-background/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:hidden">
          <Link to="/member/dashboard" aria-label="Drake Fitness member home"><img src={logo} alt="Drake Fitness" className="w-36" /></Link>
          <Drawer shouldScaleBackground={false}>
            <DrawerTrigger asChild><Button variant="ghost" size="icon" aria-label="More member options" className="h-12 w-12 text-foreground"><MoreHorizontal /></Button></DrawerTrigger>
            <DrawerContent className="pb-[max(1rem,env(safe-area-inset-bottom))]">
              <DrawerHeader><DrawerTitle className="font-hero text-2xl uppercase tracking-normal">Your member account</DrawerTitle><DrawerDescription>Drake Fitness</DrawerDescription></DrawerHeader>
              <div className="mx-auto grid w-full max-w-md gap-2 px-4 pb-4">
                <div className="pb-1">
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">Appearance</p>
                  <AppearanceControl />
                </div>
                {navItems.slice(4, 6).map(item => <DrawerClose asChild key={item.href}><Button asChild variant="outline" className="min-h-12 justify-start normal-case tracking-normal"><Link to={item.href} onPointerEnter={warm(item.href)} onFocus={warm(item.href)} onTouchStart={warm(item.href)}><item.icon />{item.label}</Link></Button></DrawerClose>)}
                <DrawerClose asChild><Button asChild variant="outline" className="min-h-12 justify-start normal-case tracking-normal"><Link to="/member/profile" onPointerEnter={warm('/member/profile')} onFocus={warm('/member/profile')} onTouchStart={warm('/member/profile')}><User />Profile & app installation</Link></Button></DrawerClose>
                {isAdmin && <DrawerClose asChild><Button asChild variant="outline" className="min-h-12 justify-start normal-case tracking-normal"><Link to="/admin/dashboard">Admin Portal<ArrowUpRight /></Link></Button></DrawerClose>}
                {(isAdmin || isCoach) && <DrawerClose asChild><Button asChild variant="outline" className="min-h-12 justify-start normal-case tracking-normal"><Link to="/coach/dashboard">Coach Portal<ArrowUpRight /></Link></Button></DrawerClose>}
                <DrawerClose asChild><Button asChild variant="ghost" className="min-h-12 normal-case tracking-normal"><Link to="/">Studio website<ArrowUpRight /></Link></Button></DrawerClose>
              </div>
            </DrawerContent>
          </Drawer>
        </header>
        <div className="flex min-h-dvh">
          <aside className="member-sidebar sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-background p-5 md:flex lg:w-64 lg:p-6">
            <Link to="/member/dashboard" aria-label="Drake Fitness member home" className="mb-2 block py-4"><img src={logo} alt="Drake Fitness" className="w-44" /></Link>
            <p className="mb-8 text-xs text-muted-foreground">MEMBER PORTAL</p>
            <nav aria-label="Member navigation" className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Button key={item.href} asChild variant="ghost" className={cn('relative min-h-12 w-full justify-start gap-3 px-3 text-sm normal-case tracking-normal', active(item.href) ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                    <Link to={item.href} aria-current={active(item.href) ? 'page' : undefined} onPointerEnter={warm(item.href)} onFocus={warm(item.href)} onTouchStart={warm(item.href)}><Icon className="h-5 w-5" />{item.label}</Link>
                  </Button>
                );
              })}
            </nav>
            <div className="mt-auto space-y-3 border-t pt-4">
              <div>
                <p className="mb-1.5 text-xs font-medium text-muted-foreground">Appearance</p>
                <AppearanceControl compact />
              </div>
              <AppInstall />
              <Button asChild variant="ghost" className="min-h-12 w-full justify-start text-muted-foreground normal-case tracking-normal"><Link to="/">Studio website<ArrowUpRight /></Link></Button>
            </div>
            {(isAdmin || isCoach) && (
              <div className="mt-2 space-y-1 border-t pt-3">
                {isAdmin && <Button asChild variant="ghost" className="min-h-10 w-full justify-start text-muted-foreground normal-case tracking-normal"><Link to="/admin/dashboard">Admin Portal<ArrowUpRight /></Link></Button>}
                <Button asChild variant="ghost" className="min-h-10 w-full justify-start text-muted-foreground normal-case tracking-normal"><Link to="/coach/dashboard">Coach Portal<ArrowUpRight /></Link></Button>
              </div>
            )}
          </aside>
          <main id="member-content" className="member-content min-w-0 flex-1 p-4 pb-24 sm:p-6 sm:pb-24 md:p-8 lg:p-10">
            <OfflineNotice action="Booking and payments" className="mx-auto mb-5 max-w-5xl" />
            {showTransferBanner && (
              <Link to="/member/billing" className="mx-auto mb-5 flex max-w-5xl items-center gap-3 rounded-2xl border border-accent bg-accent/10 p-4 text-sm text-foreground transition-colors hover:bg-accent/20">
                <CreditCard className="h-5 w-5 shrink-0 text-accent" />
                <span className="flex-1"><strong>Finish moving your membership.</strong> Add your card to keep it going{renewal && renewal >= studioDateKey(new Date()) ? `. Nothing is charged before ${formatStudio(`${renewal}T17:00:00Z`, { month: 'long', day: 'numeric' })}` : ''}.</span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            )}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
                className="mx-auto max-w-5xl"
              >
                <Suspense fallback={<MemberRouteSkeleton />}>{outlet}</Suspense>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>
        <nav aria-label="Member quick navigation" className="member-dock fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-background/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden">
          {dockItems.map((item, index) => <Button asChild key={item.href} variant="ghost" className={cn('relative h-14 min-w-0 flex-col gap-1 px-0 text-[11px] normal-case tracking-normal', active(item.href) ? 'text-accent hover:bg-muted hover:text-accent' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
            <Link to={item.href} aria-current={active(item.href) ? 'page' : undefined} onPointerEnter={warm(item.href)} onFocus={warm(item.href)} onTouchStart={warm(item.href)}>
              {active(item.href) && <motion.span layoutId="member-active-tab" className="absolute inset-x-2 inset-y-0 rounded-lg bg-accent/10" transition={{ type: 'spring', stiffness: 380, damping: 32 }} />}
              <item.icon className="relative h-5 w-5" /><span className="relative">{dockLabels[index]}</span>
            </Link>
          </Button>)}
        </nav>
      </div>
      </MotionConfig>
    </AppThemeProvider>
  );
}
