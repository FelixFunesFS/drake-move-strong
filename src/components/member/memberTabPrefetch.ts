type MemberTabLoader = () => Promise<unknown>;

const tabLoaders: Record<string, MemberTabLoader> = {
  '/member/dashboard': () => import('@/pages/member/Dashboard'),
  '/member/bookings': () => import('@/pages/member/MyBookings'),
  '/member/workouts': () => import('@/pages/member/Workouts'),
  '/member/billing': () => import('@/pages/member/Billing'),
  '/member/profile': () => import('@/pages/member/Profile'),
  '/member/videos': () => import('@/pages/member/Videos'),
  '/member/contracts': () => import('@/pages/member/Contracts'),
};

const pending = new Map<string, Promise<void>>();

/** Warm a route's existing lazy chunk without mounting it or running its queries. */
export function prefetchMemberTab(path: string): Promise<void> {
  const loader = tabLoaders[path];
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

const coreTabs = [
  '/member/dashboard',
  '/member/bookings',
  '/member/workouts',
  '/member/billing',
  '/member/profile',
];

/** Download core tabs only when the browser is idle and the connection allows it. */
export function prefetchCoreMemberTabs() {
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;

  if (connection?.saveData || /(?:^|-)2g/.test(connection?.effectiveType ?? '')) return;
  coreTabs.forEach(path => { void prefetchMemberTab(path); });
}
