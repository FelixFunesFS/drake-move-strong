import { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/LazyAuthContext';
import { Button } from '@/components/ui/button';
import { StaffMobileDock, StaffModeSwitcher } from '@/components/staff/StaffModeSwitcher';
import { AppThemeProvider } from '@/components/theme/AppThemeProvider';
import { AppearanceControl } from '@/components/theme/AppearanceControl';
import { 
  LayoutDashboard, 
  Users, 
  Calendar, 
  Layers, 
  LogOut, 
  Menu,
  X,
  Image,
  Megaphone,
  PlayCircle,
  Mail,
  FileText,
  Dumbbell,
  ClipboardList,
  BarChart3,
  BookOpen, Rocket } from 'lucide-react';
import { useState } from 'react';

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
      <header className="md:hidden border-b bg-surface-1/95 text-foreground backdrop-blur-xl sticky top-0 z-50">
        <div className="flex items-center justify-between gap-2 px-4 py-2.5">
          <Link to="/admin/dashboard" className="font-hero text-lg uppercase">
            Owner
          </Link>
          <StaffModeSwitcher currentMode="owner" compact />
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileMenuOpen}
            className="h-11 w-11 text-foreground hover:bg-muted"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </Button>
        </div>
        
        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <nav className="px-4 pb-4 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href;
              
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMobileMenuOpen(false)}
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
            <div className="pt-2">
              <p className="mb-1.5 px-1 text-xs font-medium text-muted-foreground">Appearance</p>
              <AppearanceControl compact />
            </div>
            <button
              onClick={signOut}
              className="flex items-center gap-3 px-4 py-3 rounded-lg font-medium w-full text-left text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <LogOut className="h-5 w-5" />
              Sign Out
            </button>
          </nav>
        )}
      </header>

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
