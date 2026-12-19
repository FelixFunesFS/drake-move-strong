import { prefetchRoute, registerRoutes } from './routeLoading';

export type Portal = 'member' | 'coach' | 'owner';

/** Every screen that renders inside a portal shell. App.tsx turns these loaders into routes; the shells and links prefetch them. */
export const PORTAL_SCREENS = registerRoutes({
  '/member/dashboard': () => import('@/pages/member/Dashboard'),
  '/member/billing': () => import('@/pages/member/Billing'),
  '/member/bookings': () => import('@/pages/member/MyBookings'),
  '/member/profile': () => import('@/pages/member/Profile'),
  '/member/videos': () => import('@/pages/member/Videos'),
  '/member/videos/:id': () => import('@/pages/member/VideoPlayer'),
  '/member/contracts': () => import('@/pages/member/Contracts'),
  '/member/workouts': () => import('@/pages/member/Workouts'),
  '/member/checkin': () => import('@/pages/member/CheckIn'),
  '/member/challenges': () => import('@/pages/member/Challenges'),
  '/member/challenges/:id': () => import('@/pages/member/ChallengeDetail'),

  '/coach/dashboard': () => import('@/pages/coach/Dashboard'),
  '/coach/members': () => import('@/pages/coach/Members'),
  '/coach/classes': () => import('@/pages/coach/Classes'),
  '/coach/templates': () => import('@/pages/coach/Templates'),
  '/coach/templates/builder': () => import('@/pages/coach/TemplateBuilder'),
  '/coach/progress': () => import('@/pages/coach/Progress'),

  '/admin/dashboard': () => import('@/pages/admin/Dashboard'),
  '/admin/reports': () => import('@/pages/admin/RevenueReports'),
  '/admin/launch': () => import('@/pages/admin/Launch'),
  '/admin/status': () => import('@/pages/admin/Status'),
  '/admin/members': () => import('@/pages/admin/Members'),
  '/admin/members/:id': () => import('@/pages/admin/MemberDetail'),
  '/admin/billing-settings': () => import('@/pages/admin/BillingSettings'),
  '/admin/schedule': () => import('@/pages/admin/ScheduleManager'),
  '/admin/class-types': () => import('@/pages/admin/ClassTypes'),
  '/admin/exercises': () => import('@/pages/admin/Exercises'),
  '/admin/videos': () => import('@/pages/admin/Videos'),
  '/admin/challenges': () => import('@/pages/admin/Challenges'),
  '/admin/contracts': () => import('@/pages/admin/Contracts'),
  '/admin/messaging': () => import('@/pages/admin/MessagingMonitor'),
  '/admin/promotions': () => import('@/pages/admin/Promotions'),
  '/admin/blog': () => import('@/pages/admin/Blog'),
  '/admin/og-images': () => import('@/pages/admin/OGImages'),
  '/admin/social-graphics': () => import('@/pages/admin/SocialGraphics'),
  '/admin/email-sequences': () => import('@/pages/admin/EmailSequences'),
});

export type PortalScreenPath = keyof typeof PORTAL_SCREENS;

export const loadAppThemeScope = () => import('@/components/theme/AppThemeScope');
export const loadMemberShell = () => import('@/components/member/MemberLayout');
export const loadStaffShell = () => import('@/components/staff/StaffLayout');

/** The phone-dock destinations of each portal: worth downloading before the first tap. */
const CORE_SCREENS: Record<Portal, PortalScreenPath[]> = {
  member: ['/member/dashboard', '/member/bookings', '/member/workouts', '/member/billing', '/member/profile'],
  coach: ['/coach/dashboard', '/coach/classes', '/coach/templates', '/coach/members'],
  owner: ['/admin/dashboard', '/admin/members', '/admin/reports', '/admin/messaging'],
};

/** Download a portal's main screens, unless the visitor asked to save data or is on a very slow connection. */
export function prefetchCorePortalScreens(portal: Portal) {
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;

  if (connection?.saveData || /(?:^|-)2g/.test(connection?.effectiveType ?? '')) return;
  CORE_SCREENS[portal].forEach(path => { void prefetchRoute(path); });
}

/** On a hard load of a portal screen, download its shell and code alongside the sign-in check instead of after it. */
export function warmPortalEntry(pathname: string) {
  if (!(pathname in PORTAL_SCREENS)) return;
  void loadAppThemeScope();
  void (pathname.startsWith('/member/') ? loadMemberShell() : loadStaffShell());
  void prefetchRoute(pathname);
}
