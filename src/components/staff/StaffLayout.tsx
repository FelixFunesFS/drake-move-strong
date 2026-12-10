import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowUpRight, Dumbbell, Eye, HelpCircle, LogOut, MoreHorizontal, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/LazyAuthContext';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import OfflineNotice from '@/components/OfflineNotice';
import { PortalDock } from '@/components/portal/PortalDock';
import { PortalOutlet } from '@/components/portal/PortalOutlet';
import { AppearanceControl } from '@/components/theme/AppearanceControl';
import { WithTip } from '@/components/ui/info-tip';
import type { StaffMode } from '@/lib/staffMode';
import logo from '@/assets/drake-fitness-logo2.png';
import { StaffGuideDialog } from './StaffGuideDialog';
import { StaffModeSwitcher } from './StaffModeSwitcher';
import { STAFF_NAV } from './staffNav';
import { ActiveSessionLinks } from '@/components/workouts/ActiveSessionLinks';

const menuRow = 'flex min-h-12 w-full items-center gap-3 rounded-lg px-4 py-2.5 text-left text-sm font-medium transition-colors';
const quiet = 'text-muted-foreground hover:bg-muted hover:text-foreground';

/**
 * The Coach and Owner shell: one instance for both modes, so the header, menu and dock stay mounted while staff
 * move between screens and switch modes; only the outlet changes. The mode follows the address and is
 * presentation only: Owner screens carry their own admin check in App.tsx.
 */
export default function StaffLayout() {
  const { pathname } = useLocation();
  const { profile, signOut, isAdmin } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [rail, setRail] = useState(() => {
    try { return localStorage.getItem('staff-navigation-rail') === 'true'; } catch { return false; }
  });
  const toggleRail = () => setRail(previous => {
    const next = !previous;
    try { localStorage.setItem('staff-navigation-rail', String(next)); } catch { /* Navigation still works without storage. */ }
    return next;
  });
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const mode: StaffMode = isAdmin && pathname.startsWith('/admin') ? 'owner' : 'coach';
  const nav = STAFF_NAV[mode];
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div className="touch-comfort app-canvas min-h-dvh text-foreground">
      <a href="#staff-content" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-[60] focus:bg-accent focus:p-3 focus:text-accent-foreground">Skip to content</a>

      <header className="sticky top-0 z-40 border-b bg-surface-1/95 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:hidden">
        <div className="flex min-h-16 items-center justify-between gap-2 px-4 py-2">
          <Link to={nav.home} aria-label={`Drake Fitness ${nav.name.toLowerCase()} home`} className="shrink-0">
            <img src={logo} alt="Drake Fitness" className="w-28" />
          </Link>
          <StaffModeSwitcher currentMode={mode} compact />
          <WithTip tip={`All ${nav.name.toLowerCase()} screens, appearance and sign out`} side="bottom">
          <Button
            ref={moreButtonRef}
            variant="ghost"
            size="icon"
            onClick={() => setMenuOpen(true)}
            aria-label={`More ${nav.name.toLowerCase()} options`}
            aria-expanded={menuOpen}
            className="h-11 w-11 shrink-0 text-foreground hover:bg-muted"
          >
            <MoreHorizontal className="h-5 w-5" />
          </Button>
          </WithTip>
        </div>
      </header>

      <Drawer open={menuOpen} onOpenChange={setMenuOpen} shouldScaleBackground={false}>
        <DrawerContent className="max-h-[85dvh] pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerHeader>
            <DrawerTitle className="font-hero text-2xl uppercase tracking-normal">{nav.name} menu</DrawerTitle>
            <DrawerDescription>{profile?.first_name || 'Drake Fitness'}</DrawerDescription>
          </DrawerHeader>
          <nav aria-label={`${nav.name} mobile menu`} className="mx-auto flex w-full max-w-md flex-col gap-1.5 overflow-y-auto px-4 pb-4">
            <StaffModeSwitcher currentMode={mode} compact />
            <div className="pb-2">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Appearance</p>
              <AppearanceControl />
            </div>
            {nav.items.map((item, idx) => (
              <div key={item.href}>
                {item.section && item.section !== nav.items[idx - 1]?.section && (
                  <p className={cn('app-kicker px-4 pb-1', idx > 0 && 'pt-3')}>
                    {item.section}
                  </p>
                )}
                <DrawerClose asChild>
                  <Link
                    to={item.href}
                    aria-current={isActive(item.href) ? 'page' : undefined}
                    className={cn(menuRow, isActive(item.href) ? 'app-nav-current' : 'text-foreground hover:bg-muted')}
                  >
                    <item.icon className="h-5 w-5" aria-hidden />
                    {item.label}
                  </Link>
                </DrawerClose>
              </div>
            ))}
            <div className="mt-2 space-y-1.5 border-t pt-3">
              {isAdmin && (
                <DrawerClose asChild>
                  <button type="button" onClick={() => setGuideOpen(true)} className={cn(menuRow, quiet)}>
                    <HelpCircle className="h-5 w-5" aria-hidden />
                    How Coach &amp; Owner modes work
                  </button>
                </DrawerClose>
              )}
              <DrawerClose asChild>
                <Link to="/member/dashboard" className={cn(menuRow, quiet)}>
                  <Eye className="h-5 w-5" aria-hidden />
                  Preview Member View
                </Link>
              </DrawerClose>
              <DrawerClose asChild>
                <Link to="/" className={cn(menuRow, quiet)}>
                  <ArrowUpRight className="h-5 w-5" aria-hidden />
                  Studio website
                </Link>
              </DrawerClose>
              <button type="button" onClick={() => { setMenuOpen(false); signOut(); }} className={cn(menuRow, quiet)}>
                <LogOut className="h-5 w-5" aria-hidden />
                Sign Out
              </button>
            </div>
          </nav>
        </DrawerContent>
      </Drawer>

      <aside className={cn('fixed left-0 top-0 z-30 hidden h-dvh flex-col overflow-y-auto border-r bg-surface-1 md:flex', rail ? 'w-16' : 'w-64')}>
        <div className={cn('space-y-3 border-b', rail ? 'p-2' : 'p-5')}>
          <WithTip tip={rail ? 'Expand navigation' : 'Collapse navigation'} side="right">
            <Button variant="ghost" size="icon" className="h-12 w-12" aria-label={rail ? 'Expand navigation' : 'Collapse navigation'} aria-expanded={!rail} onClick={toggleRail}>
              {rail ? <PanelLeftOpen className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
            </Button>
          </WithTip>
          {rail ? <WithTip tip="Drake Fitness home" side="right"><Link to={nav.home} aria-label="Drake Fitness home" className="flex h-12 w-12 items-center justify-center rounded-lg text-primary hover:bg-highlight"><Dumbbell className="h-6 w-6" /></Link></WithTip> : <>
          <Link to={nav.home} aria-label={`Drake Fitness ${nav.name.toLowerCase()} home`} className="block">
            <img src={logo} alt="Drake Fitness" className="w-40" />
          </Link>
          <p className="text-sm text-muted-foreground">{profile?.first_name || nav.fallbackName}</p>
          <StaffModeSwitcher currentMode={mode} onOpenGuide={() => setGuideOpen(true)} />
          </>}
        </div>

        <nav aria-label={`${nav.name} navigation`} className={cn('flex-1 space-y-1', rail ? 'p-2' : 'p-4')}>
          {nav.items.map((item, idx) => (
            <div key={item.href}>
              {!rail && item.section && item.section !== nav.items[idx - 1]?.section && (
                <p className={cn('app-kicker px-4 pb-1', idx > 0 && 'pt-4')}>
                  {item.section}
                </p>
              )}
              <WithTip tip={item.label} side="right"><Link
                to={item.href}
                aria-label={item.label}
                aria-current={isActive(item.href) ? 'page' : undefined}
                className={cn(
                  'flex min-h-12 items-center gap-3 rounded-lg text-sm font-medium transition-colors',
                  rail ? 'w-12 justify-center' : 'px-4 py-2.5',
                  isActive(item.href) ? 'app-nav-current' : quiet,
                )}
              >
                <item.icon className="h-5 w-5 shrink-0" aria-hidden />
                {!rail && item.label}
              </Link></WithTip>
            </div>
          ))}
        </nav>

        <div className={cn('space-y-2 border-t', rail ? 'p-2' : 'p-4')}>
          {rail ? <WithTip tip="More options & appearance" side="right"><Button variant="ghost" size="icon" className="h-12 w-12" aria-label="More options & appearance" onClick={() => setMenuOpen(true)}><MoreHorizontal className="h-5 w-5" /></Button></WithTip> : <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Appearance</p>
            <AppearanceControl compact />
          </div>}
          <WithTip tip="Sign out" side="right"><Button variant="ghost" aria-label="Sign out" onClick={signOut} className={cn(rail ? 'h-12 w-12 p-0' : 'w-full justify-start', quiet)}>
            <LogOut className={cn('h-5 w-5', !rail && 'mr-2')} />
            {!rail && 'Sign Out'}
          </Button></WithTip>
          <WithTip tip="Studio website" side="right"><Link to="/" aria-label="Studio website" className={cn('flex min-h-12 items-center gap-2 rounded-lg text-sm text-muted-foreground hover:bg-highlight hover:text-foreground', rail ? 'w-12 justify-center' : 'px-4 py-2')}>
            <ArrowUpRight className="h-5 w-5" />{!rail && 'Back to Website'}
          </Link></WithTip>
        </div>
      </aside>

      <main id="staff-content" className={cn('portal-content min-w-0 p-4 sm:p-6 md:p-8', rail ? 'md:ml-16 lg:[--staff-page-width:calc(100vw-4rem)]' : 'md:ml-64 lg:[--staff-page-width:calc(100vw-16rem)]')}>
        {nav.offlineAction && <OfflineNotice action={nav.offlineAction} className="mx-auto mb-5 max-w-7xl" />}
        <div className="mx-auto max-w-7xl"><ActiveSessionLinks /></div>
        <PortalOutlet portal={mode} className="mx-auto max-w-7xl" />
      </main>

      <PortalDock label={`${nav.name} navigation`} items={nav.dock} onOpenMore={() => setMenuOpen(true)} />
      {isAdmin && <StaffGuideDialog open={guideOpen} onOpenChange={setGuideOpen} returnFocusRef={moreButtonRef} />}
    </div>
  );
}
