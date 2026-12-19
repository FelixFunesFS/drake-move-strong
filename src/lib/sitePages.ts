import { registerRoutes } from './routeLoading';

const studioDisplay = () => import('@/pages/coach/StudioDisplay');

/**
 * Every page outside the portal shells that loads on demand: the public site, sign-in and the full-screen
 * studio and workout screens. App.tsx turns these loaders into routes; links to them prefetch on hover, touch or focus.
 */
export const SITE_PAGES = registerRoutes({
  '/about': () => import('@/pages/About'),
  '/classes': () => import('@/pages/Classes'),
  '/coaching': () => import('@/pages/Coaching'),
  '/pricing': () => import('@/pages/Pricing'),
  '/schedule': () => import('@/pages/Schedule'),
  '/contact': () => import('@/pages/Contact'),
  '/success-stories': () => import('@/pages/SuccessStories'),
  '/faq': () => import('@/pages/FAQ'),
  '/privacy': () => import('@/pages/Privacy'),
  '/terms': () => import('@/pages/Terms'),
  '/accessibility': () => import('@/pages/Accessibility'),
  '/insights': () => import('@/pages/Insights'),
  '/insights/:slug': () => import('@/pages/InsightPost'),
  '/auth': () => import('@/pages/Auth'),
  '/unsubscribe': () => import('@/pages/Unsubscribe'),
  '/editorial-approval': () => import('@/pages/EditorialApproval'),
  '/owner-checklist': () => import('@/pages/OwnerChecklist'),
  '/kiosk': () => import('@/pages/Kiosk'),

  // Landing pages
  '/new-year': () => import('@/pages/NewYearChallenge'),
  '/intro': () => import('@/pages/ResetWeekAlt'),
  '/ruckathon': () => import('@/pages/Ruckathon'),
  '/welcome': () => import('@/pages/Welcome'),
  '/community-class': () => import('@/pages/CommunityClass'),
  '/intake': () => import('@/pages/Intake'),

  // Local service pages
  '/low-impact-fitness-charleston': () => import('@/pages/services/LowImpactFitnessCharleston'),
  '/strength-training-charleston': () => import('@/pages/services/StrengthTrainingCharleston'),
  '/west-ashley-fitness': () => import('@/pages/services/WestAshleyFitness'),
  '/try-free-charleston': () => import('@/pages/services/ResetWeekCharleston'),

  // Full-screen app screens
  '/member/workouts/:planId/session': () => import('@/pages/member/WorkoutSession'),
  '/coach/display': studioDisplay,
  '/coach/display/:sessionId': studioDisplay,
  '/coach/remote/:sessionId': () => import('@/pages/coach/DisplayRemote'),
});

export type SitePagePath = keyof typeof SITE_PAGES;
