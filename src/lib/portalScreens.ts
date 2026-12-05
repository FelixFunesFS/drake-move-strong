import type { ComponentType } from 'react';

export type Portal = 'member' | 'coach' | 'owner';

type ScreenLoader = () => Promise<{ default: ComponentType }>;
const defineScreens = <Path extends string>(screens: Record<Path, ScreenLoader>) => screens;

/** Every screen that renders inside a portal shell. App.tsx wraps these loaders in React.lazy; the shells prefetch them. */
export const PORTAL_SCREENS = defineScreens({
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

const pending = new Map<string, Promise<void>>();

/** Download a screen's code without mounting it or running its queries. Unknown paths are ignored. */
export function prefetchPortalScreen(path: string): Promise<void> {
  const loader = (PORTAL_SCREENS as Record<string, ScreenLoader | undefined>)[path];
  if (!loader) return Promise.resolve();

  const cached = pending.get(path);
  if (cached) return cached;

  const request = loader().then(() => undefined).catch(() => {
    // A later tap or hover can retry after an interrupted network request.
    pending.delete(path);
  });
  pending.set(path, request);
  return request;
}

/** Download a portal's main screens, unless the visitor asked to save data or is on a very slow connection. */
export function prefetchCorePortalScreens(portal: Portal) {
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;

  if (connection?.saveData || /(?:^|-)2g/.test(connection?.effectiveType ?? '')) return;
  CORE_SCREENS[portal].forEach(path => { void prefetchPortalScreen(path); });
}

/** Link props that start the download as soon as a tap, hover or keyboard focus shows intent. */
export function warmOnIntent(href: string) {
  const warm = () => { void prefetchPortalScreen(href); };
  return { onPointerEnter: warm, onFocus: warm, onTouchStart: warm };
}

/** On a hard load of a portal screen, download its shell and code alongside the sign-in check instead of after it. */
export function warmPortalEntry(pathname: string) {
  if (!(pathname in PORTAL_SCREENS)) return;
  void loadAppThemeScope();
  void (pathname.startsWith('/member/') ? loadMemberShell() : loadStaffShell());
  void prefetchPortalScreen(pathname);
}
