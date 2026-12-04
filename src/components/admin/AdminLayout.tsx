import { ReactNode, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/LazyAuthContext';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { StaffMobileDock, StaffModeSwitcher } from '@/components/staff/StaffModeSwitcher';
import { AppThemeProvider } from '@/components/theme/AppThemeProvider';
import { AppearanceControl } from '@/components/theme/AppearanceControl';
import logo from '@/assets/drake-fitness-logo2.png';
import { 
  LayoutDashboard, 
  Users, 
  Calendar, 
  Layers, 
  LogOut, 
  MoreHorizontal,
  ArrowUpRight,
  Eye,
  Image,
  Megaphone,
  PlayCircle,
  Mail,
  FileText,
  Dumbbell,
  ClipboardList,
  BarChart3,
  BookOpen, Rocket } from 'lucide-react';

interface AdminLayoutProps {
  children: ReactNode;
}

const navItems = [
  { href: '/admin/dashboard', label: 'Today', icon: LayoutDashboard },
  { href: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { href: '/admin/launch', label: 'Launch & Migration', icon: Rocket },
  { href: '/admin/members', label: 'Members', icon: Users },
  { href: '/admin/billing-settings', label: 'Membership Settings', icon: Layers },
  { href: '/admin/schedule', label: 'Schedule', icon: Calendar },
  { href: '/admin/class-types', label: 'Class Types', icon: Layers },
  { href: '/kiosk', label: 'Front Desk Check-In', icon: Calendar },
  { href: '/admin/exercises', label: 'Movement Library', icon: Dumbbell },
  { href: '/coach/templates', label: 'Workouts & Studio Screen', icon: ClipboardList },
  { href: '/admin/videos', label: 'Videos', icon: PlayCircle },
  { href: '/admin/contracts', label: 'Contracts', icon: FileText },
  { href: '/admin/messaging', label: 'Messaging', icon: Mail },
  { href: '/admin/promotions', label: 'Promotions', icon: Megaphone },
  { href: '/admin/blog', label: 'Blog Posts', icon: BookOpen },
  { href: '/admin/og-images', label: 'OG Images', icon: Image },
  { href: '/admin/social-graphics', label: 'Social Graphics', icon: Image },
  { href: '/admin/social-generator', label: 'Content Studio', icon: Image },
  { href: '/admin/email-sequences', label: 'Email Playbook (PunchPass era)', icon: Mail },
];

export default function AdminLayout({ children }: AdminLayoutProps) {
  const location = useLocation();
  const { profile, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <AppThemeProvider>
    <div className="touch-comfort min-h-screen bg-background text-foreground overscroll-y-contain">
      {/* Mobile Header */}
      <header className="md:hidden sticky top-0 z-40 border-b bg-surface-1/95 pt-[env(safe-area-inset-top)] text-foreground backdrop-blur-xl">
        <div className="flex min-h-16 items-center justify-between gap-2 px-4 py-2">
          <Link to="/admin/dashboard" aria-label="Drake Fitness owner home" className="shrink-0">
            <img src={logo} alt="Drake Fitness" className="w-28" />
          </Link>
          <StaffModeSwitcher currentMode="owner" compact />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="More owner options"
            aria-expanded={mobileMenuOpen}
            className="h-11 w-11 shrink-0 text-foreground hover:bg-muted"
          >
            <MoreHorizontal className="h-5 w-5" />
          </Button>
        </div>
      </header>

      <Drawer open={mobileMenuOpen} onOpenChange={setMobileMenuOpen} shouldScaleBackground={false}>
        <DrawerContent className="max-h-[85dvh] pb-[max(1rem,env(safe-area-inset-bottom))]">
          <DrawerHeader>
            <DrawerTitle className="font-hero text-2xl uppercase tracking-normal">Owner menu</DrawerTitle>
            <DrawerDescription>{profile?.first_name || 'Drake Fitness'}</DrawerDescription>
          </DrawerHeader>
          <nav aria-label="Owner mobile menu" className="mx-auto flex w-full max-w-md flex-col gap-1.5 overflow-y-auto px-4 pb-4">
            <div className="pb-2">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Appearance</p>
              <AppearanceControl />
            </div>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href;
              return (
                <DrawerClose asChild key={item.href}>
                  <Link
                    to={item.href}
                    className={cn(
                      'flex min-h-12 items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium transition-colors',
                      isActive ? 'bg-accent text-accent-foreground' : 'text-foreground hover:bg-muted',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {item.label}
                  </Link>
                </DrawerClose>
              );
            })}
            <div className="mt-2 space-y-1.5 border-t pt-3">
              <DrawerClose asChild>
                <Link to="/member/dashboard" className="flex min-h-12 items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                  <Eye className="h-5 w-5" />
                  Preview Member View
                </Link>
              </DrawerClose>
              <DrawerClose asChild>
                <Link to="/" className="flex min-h-12 items-center gap-3 rounded-lg px-4 py-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
                  <ArrowUpRight className="h-5 w-5" />
                  Studio website
                </Link>
              </DrawerClose>
              <button
                type="button"
                onClick={() => { setMobileMenuOpen(false); signOut(); }}
                className="flex min-h-12 w-full items-center gap-3 rounded-lg px-4 py-2.5 text-left text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <LogOut className="h-5 w-5" />
                Sign Out
              </button>
            </div>
          </nav>
        </DrawerContent>
      </Drawer>

      <div className="flex">
        {/* Desktop Sidebar */}
        <aside className="hidden md:flex flex-col w-64 h-screen overflow-y-auto border-r bg-surface-1 text-foreground fixed left-0 top-0">
          <div className="p-5 border-b space-y-3">
            <Link to="/admin/dashboard" className="font-hero text-xl uppercase">
              Drake Fitness
            </Link>
            <p className="text-sm text-muted-foreground mt-1">
              {profile?.first_name || 'Admin'}
            </p>
            <StaffModeSwitcher currentMode="owner" />
          </div>
          
          <nav className="flex-1 p-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href;
              
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-colors",
                    isActive 
                      ? "bg-accent text-accent-foreground" 
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          
          <div className="p-4 border-t">
            <div className="mb-3">
              <p className="mb-1.5 text-xs font-medium text-muted-foreground">Appearance</p>
              <AppearanceControl compact />
            </div>
            <Button
              variant="ghost"
              onClick={signOut}
              className="w-full justify-start text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <LogOut className="mr-2 h-5 w-5" />
              Sign Out
            </Button>
            <Link
              to="/"
              className="flex items-center gap-2 px-4 py-2 text-sm text-muted-foreground hover:text-foreground mt-2"
            >
              ← Back to Website
            </Link>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 md:ml-64 p-6 pb-24 md:p-8">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
      <StaffMobileDock mode="owner" onOpenMore={() => setMobileMenuOpen(true)} />
    </div>
    </AppThemeProvider>
  );
}
