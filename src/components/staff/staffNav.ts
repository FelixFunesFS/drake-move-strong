import {
  Archive,
  BarChart3,
  BookOpen,
  Calendar,
  ClipboardList,
  DollarSign,
  Dumbbell,
  FileText,
  LayoutDashboard,
  Mail,
  Megaphone,
  Palette,
  PlayCircle,
  Rocket,
  ScanLine,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Tags,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { PortalDockItem } from '@/components/portal/PortalDock';
import type { StaffMode } from '@/lib/staffMode';

export interface StaffNavItem extends PortalDockItem {
  section?: string;
}

interface StaffNav {
  home: string;
  /** Used in accessible names: "Coach menu", "Owner navigation". */
  name: string;
  fallbackName: string;
  /** What stops working offline, shown in the offline notice. Omit to show no notice. */
  offlineAction?: string;
  items: StaffNavItem[];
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
      { href: '/admin/dashboard', label: 'Today', icon: LayoutDashboard, section: 'Studio' },
      { href: '/admin/reports', label: 'Reports', icon: BarChart3, section: 'Studio' },
      { href: '/admin/launch', label: 'Launch & Migration', icon: Rocket, section: 'Studio' },
      { href: '/admin/members', label: 'Members', icon: Users, section: 'Studio' },
      { href: '/admin/billing-settings', label: 'Membership Settings', icon: SlidersHorizontal, section: 'Studio' },
      { href: '/admin/schedule', label: 'Schedule', icon: Calendar, section: 'Classes & Training' },
      { href: '/admin/class-types', label: 'Class Types', icon: Tags, section: 'Classes & Training' },
      { href: '/kiosk', label: 'Front Desk Check-In', icon: ScanLine, section: 'Classes & Training' },
      { href: '/admin/exercises', label: 'Movement Library', icon: Dumbbell, section: 'Classes & Training' },
      { href: '/coach/templates', label: 'Workouts & Studio Screen', icon: ClipboardList, section: 'Classes & Training' },
      { href: '/admin/videos', label: 'Videos', icon: PlayCircle, section: 'Classes & Training' },
      { href: '/admin/contracts', label: 'Contracts', icon: FileText, section: 'Classes & Training' },
      { href: '/admin/messaging', label: 'Messaging', icon: Mail, section: 'Marketing & Content' },
      { href: '/admin/promotions', label: 'Promotions', icon: Megaphone, section: 'Marketing & Content' },
      { href: '/admin/blog', label: 'Blog Posts', icon: BookOpen, section: 'Marketing & Content' },
      { href: '/admin/og-images', label: 'OG Images', icon: Share2, section: 'Marketing & Content' },
      { href: '/admin/social-graphics', label: 'Social Graphics', icon: Palette, section: 'Marketing & Content' },
      { href: '/admin/social-generator', label: 'Content Studio', icon: Sparkles, section: 'Marketing & Content' },
      { href: '/admin/email-sequences', label: 'Email Playbook (PunchPass era)', icon: Archive, section: 'Marketing & Content' },
    ],
    dock: [
      { href: '/admin/dashboard', label: 'Today', icon: LayoutDashboard },
      { href: '/admin/members', label: 'Members', icon: Users },
      { href: '/admin/reports', label: 'Money', icon: DollarSign },
      { href: '/admin/messaging', label: 'Messages', icon: Mail },
    ],
  },
};
