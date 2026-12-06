import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { cn } from '@/lib/utils';
import { LayoutDashboard, Calendar, User, PlayCircle, FileText, Dumbbell, CreditCard, MoreHorizontal, ArrowUpRight, ChevronRight, Trophy } from 'lucide-react';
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
import { PortalDock } from '@/components/portal/PortalDock';
import { PortalOutlet } from '@/components/portal/PortalOutlet';
import { AppearanceControl } from '@/components/theme/AppearanceControl';
import logo from '@/assets/drake-fitness-logo2.png';
import { ActiveSessionLinks } from '@/components/workouts/ActiveSessionLinks';

const navItems = [
  { href: '/member/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/member/billing', label: 'Membership & Billing', icon: CreditCard },
  { href: '/member/bookings', label: 'Classes & Bookings', icon: Calendar },
  { href: '/member/workouts', label: 'Workouts', icon: Dumbbell },
  { href: '/member/challenges', label: 'Challenges', icon: Trophy },
  { href: '/member/videos', label: 'Videos', icon: PlayCircle },
  { href: '/member/contracts', label: 'Contracts', icon: FileText },
  { href: '/member/profile', label: 'Profile', icon: User },
];

const dockItems = [
  { href: '/member/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/member/bookings', label: 'Classes', icon: Calendar },
  { href: '/member/workouts', label: 'Workouts', icon: Dumbbell },
  { href: '/member/billing', label: 'Billing', icon: CreditCard },
  { href: '/member/profile', label: 'Profile', icon: User },
];

/** Phone menu: the screens that are not on the dock (Profile has its own entry below). */
const drawerItems = navItems.filter(item => item.href !== '/member/profile' && !dockItems.some(dock => dock.href === item.href));

export default function MemberLayout() {
  const location = useLocation();
  const { user, isAdmin, isCoach } = useAuth();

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

  return (
    <MotionConfig reducedMotion="user">
      <div className="member-shell app-canvas min-h-dvh text-foreground">
        <a href="#member-content" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:bg-accent focus:text-accent-foreground focus:p-3">Skip to content</a>
        <header className="sticky top-0 z-40 flex min-h-20 items-center justify-between gap-3 border-b bg-surface-1/95 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:hidden">
          <Link to="/member/dashboard" aria-label="Drake Fitness member home"><img src={logo} alt="Drake Fitness" className="w-36" /></Link>
          <Drawer shouldScaleBackground={false}>
            <DrawerTrigger asChild><Button variant="ghost" size="icon" aria-label="More member options" title="Challenges, videos, contracts, profile and appearance" className="h-12 w-12 text-foreground"><MoreHorizontal /></Button></DrawerTrigger>
            <DrawerContent className="pb-[max(1rem,env(safe-area-inset-bottom))]">
              <DrawerHeader><DrawerTitle className="font-hero text-2xl uppercase tracking-normal">Your member account</DrawerTitle><DrawerDescription>Drake Fitness</DrawerDescription></DrawerHeader>
              <div className="mx-auto grid w-full max-w-md gap-2 px-4 pb-4">
                <div className="pb-1">
                  <p className="mb-1.5 text-xs font-medium text-muted-foreground">Appearance</p>
                  <AppearanceControl />
                </div>
                {drawerItems.map(item => <DrawerClose asChild key={item.href}><Button asChild variant="outline" className="min-h-12 justify-start normal-case tracking-normal"><Link to={item.href}><item.icon />{item.label}</Link></Button></DrawerClose>)}
                <DrawerClose asChild><Button asChild variant="outline" className="min-h-12 justify-start normal-case tracking-normal"><Link to="/member/profile"><User />Profile & app installation</Link></Button></DrawerClose>
                {isAdmin && <DrawerClose asChild><Button asChild variant="outline" className="min-h-12 justify-start normal-case tracking-normal"><Link to="/admin/dashboard">Admin Portal<ArrowUpRight /></Link></Button></DrawerClose>}
                {(isAdmin || isCoach) && <DrawerClose asChild><Button asChild variant="outline" className="min-h-12 justify-start normal-case tracking-normal"><Link to="/coach/dashboard">Coach Portal<ArrowUpRight /></Link></Button></DrawerClose>}
                <DrawerClose asChild><Button asChild variant="ghost" className="min-h-12 normal-case tracking-normal"><Link to="/">Studio website<ArrowUpRight /></Link></Button></DrawerClose>
              </div>
            </DrawerContent>
          </Drawer>
        </header>
        <div className="flex min-h-dvh">
          <aside className="sticky top-0 z-30 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r bg-surface-1 p-5 shadow-[8px_0_24px_-16px_hsl(187_40%_12%/0.18)] md:flex lg:w-64 lg:p-6">
            <Link to="/member/dashboard" aria-label="Drake Fitness member home" className="mb-2 block py-4"><img src={logo} alt="Drake Fitness" className="w-44" /></Link>
            <p className="app-kicker mb-8">Member portal</p>
            <nav aria-label="Member navigation" className="space-y-1.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Button key={item.href} asChild variant="ghost" className={cn('relative min-h-12 w-full justify-start gap-3 px-3 text-sm normal-case tracking-normal', active(item.href) ? 'app-nav-current hover:bg-highlight' : 'text-muted-foreground hover:bg-muted hover:text-foreground')}>
                    <Link to={item.href} aria-current={active(item.href) ? 'page' : undefined}><Icon className="h-5 w-5" />{item.label}</Link>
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
          <main id="member-content" className="portal-content min-w-0 flex-1 p-4 sm:p-6 md:p-8 lg:p-10">
            <OfflineNotice action="Booking and payments" className="mx-auto mb-5 max-w-5xl" />
            {(isAdmin || isCoach) && <div className="mx-auto max-w-5xl"><ActiveSessionLinks /></div>}
            {showTransferBanner && (
              <Link to="/member/billing" className="mx-auto mb-5 flex max-w-5xl items-center gap-3 rounded-2xl border border-focal-strong/40 bg-accent/15 p-4 text-sm text-foreground transition-colors hover:bg-accent/25">
                <CreditCard className="h-5 w-5 shrink-0 text-focal-strong" />
                <span className="flex-1"><strong>Finish moving your membership.</strong> Add your card to keep it going{renewal && renewal >= studioDateKey(new Date()) ? `. Nothing is charged before ${formatStudio(`${renewal}T17:00:00Z`, { month: 'long', day: 'numeric' })}` : ''}.</span>
                <ChevronRight className="h-4 w-4 shrink-0" />
              </Link>
            )}
            <PortalOutlet portal="member" className="mx-auto max-w-5xl" />
          </main>
        </div>
        <PortalDock label="Member quick navigation" items={dockItems} />
      </div>
    </MotionConfig>
  );
}
