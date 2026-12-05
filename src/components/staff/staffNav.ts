import {
  BarChart3,
  BookOpen,
  Calendar,
  ClipboardList,
  DollarSign,
  Dumbbell,
  FileText,
  Image,
  Layers,
  LayoutDashboard,
  Mail,
  Megaphone,
  PlayCircle,
  Rocket,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { PortalDockItem } from '@/components/portal/PortalDock';
import type { StaffMode } from '@/lib/staffMode';

interface StaffNav {
  home: string;
  /** Used in accessible names: "Coach menu", "Owner navigation". */
  name: string;
  fallbackName: string;
  /** What stops working offline, shown in the offline notice. Omit to show no notice. */
  offlineAction?: string;
  items: PortalDockItem[];
  dock: PortalDockItem[];
}

export const STAFF_NAV: Record<StaffMode, StaffNav> = {
  coach: {
    home: '/coach/dashboard',
    name: 'Coach',
    fallbackName: 'Coach',
    offlineAction: 'Check-in and roster changes',
    items: [
      { href: '/coach/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/coach/members', label: 'My Members', icon: Users },
      { href: '/coach/classes', label: 'My Classes', icon: Calendar },
      { href: '/coach/templates', label: 'Workouts', icon: ClipboardList },
      { href: '/coach/progress', label: 'Member Progress', icon: TrendingUp },
    ],
    dock: [
      { href: '/coach/dashboard', label: 'Today', icon: LayoutDashboard },
      { href: '/coach/classes', label: 'Classes', icon: Calendar },
      { href: '/coach/templates', label: 'Workouts', icon: ClipboardList },
      { href: '/coach/members', label: 'Members', icon: Users },
    ],
  },
  owner: {
    home: '/admin/dashboard',
    name: 'Owner',
    fallbackName: 'Admin',
    items: [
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
    ],
    dock: [
      { href: '/admin/dashboard', label: 'Today', icon: LayoutDashboard },
      { href: '/admin/members', label: 'Members', icon: Users },
      { href: '/admin/reports', label: 'Money', icon: DollarSign },
      { href: '/admin/messaging', label: 'Messages', icon: Mail },
    ],
  },
};
