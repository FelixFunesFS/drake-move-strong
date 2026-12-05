import { Suspense, lazy, useEffect, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, Navigate, Outlet } from "react-router-dom";
import { LazyAuthProvider } from "@/contexts/LazyAuthContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import { PORTAL_SCREENS, loadAppThemeScope, loadMemberShell, loadStaffShell, warmPortalEntry, type PortalScreenPath } from "@/lib/portalScreens";
import Navigation from "./components/Navigation";
import ScrollToTop from "./components/ScrollToTop";
import ScrollToTopButton from "./components/ScrollToTopButton";
import MobileContactBar from "./components/MobileContactBar";
import Footer from "./components/Footer";
import AnnouncementBanner from "./components/AnnouncementBanner";
import { TodayClassesBanner } from "./components/schedule/TodayClassesBanner";
import { useScrollDirection } from "@/hooks/useScrollDirection";
import { useMetaPixel } from "@/hooks/useMetaPixel";
import { cn } from "@/lib/utils";
import { captureAttribution } from "@/lib/attribution";

// Create QueryClient outside component to avoid recreation
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Reduce initial query overhead
      staleTime: 1000 * 60, // 1 minute
      refetchOnWindowFocus: false,
    },
  },
});

// Critical path - loaded immediately
import Home from "./pages/Home";

// Lazy load non-critical routes
const About = lazy(() => import("./pages/About"));
const Classes = lazy(() => import("./pages/Classes"));
const Coaching = lazy(() => import("./pages/Coaching"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Schedule = lazy(() => import("./pages/Schedule"));
const Contact = lazy(() => import("./pages/Contact"));
const SuccessStories = lazy(() => import("./pages/SuccessStories"));
const FAQ = lazy(() => import("./pages/FAQ"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Insights = lazy(() => import("./pages/Insights"));
const InsightPost = lazy(() => import("./pages/InsightPost"));
const Auth = lazy(() => import("./pages/Auth"));


// Landing pages
const NewYearChallenge = lazy(() => import("./pages/NewYearChallenge"));
const ResetWeekAlt = lazy(() => import("./pages/ResetWeekAlt"));
const Ruckathon = lazy(() => import("./pages/Ruckathon"));
const Welcome = lazy(() => import("./pages/Welcome"));
const CommunityClass = lazy(() => import("./pages/CommunityClass"));
const Intake = lazy(() => import("./pages/Intake"));

// Service pages
const LowImpactFitnessCharleston = lazy(() => import("./pages/services/LowImpactFitnessCharleston"));

const StrengthTrainingCharleston = lazy(() => import("./pages/services/StrengthTrainingCharleston"));
const WestAshleyFitness = lazy(() => import("./pages/services/WestAshleyFitness"));
const ResetWeekCharleston = lazy(() => import("./pages/services/ResetWeekCharleston"));

// Portals: shells and screens load on demand, and the same loaders feed prefetching (src/lib/portalScreens.ts).
warmPortalEntry(window.location.pathname);
const AppThemeScope = lazy(loadAppThemeScope);
const MemberLayout = lazy(loadMemberShell);
const StaffLayout = lazy(loadStaffShell);
const screen = (path: PortalScreenPath) => lazy(PORTAL_SCREENS[path]);

// Member portal
const MemberDashboard = screen('/member/dashboard');
const MemberBilling = screen('/member/billing');
const MyBookings = screen('/member/bookings');
const MemberProfile = screen('/member/profile');
const MemberVideos = screen('/member/videos');
const MemberVideoPlayer = screen('/member/videos/:id');
const MemberContracts = screen('/member/contracts');
const MemberWorkouts = screen('/member/workouts');
const MemberCheckIn = screen('/member/checkin');
const MemberChallenges = screen('/member/challenges');
const MemberChallengeDetail = screen('/member/challenges/:id');
const MemberWorkoutSession = lazy(() => import("./pages/member/WorkoutSession"));
const Kiosk = lazy(() => import("./pages/Kiosk"));
const Unsubscribe = lazy(() => import("./pages/Unsubscribe"));

// Owner portal
const AdminDashboard = screen('/admin/dashboard');
const AdminRevenueReports = screen('/admin/reports');
const AdminLaunch = screen('/admin/launch');
const AdminMembers = screen('/admin/members');
const AdminMemberDetail = screen('/admin/members/:id');
const AdminBillingSettings = screen('/admin/billing-settings');
const AdminScheduleManager = screen('/admin/schedule');
const AdminClassTypes = screen('/admin/class-types');
const AdminExercises = screen('/admin/exercises');
const AdminVideos = screen('/admin/videos');
const AdminChallenges = screen('/admin/challenges');
const AdminContracts = screen('/admin/contracts');
const AdminMessagingMonitor = screen('/admin/messaging');
const Promotions = screen('/admin/promotions');
const AdminBlog = screen('/admin/blog');
const AdminOGImages = screen('/admin/og-images');
const AdminSocialGraphics = screen('/admin/social-graphics');
const AdminEmailSequences = screen('/admin/email-sequences');

// Coach portal
const CoachDashboard = screen('/coach/dashboard');
const CoachMembers = screen('/coach/members');
const CoachClasses = screen('/coach/classes');
const CoachTemplates = screen('/coach/templates');
const CoachTemplateBuilder = screen('/coach/templates/builder');
const CoachProgress = screen('/coach/progress');

// Studio screens: full screen and always dark, outside the portal shells
const StudioDisplay = lazy(() => import("./pages/coach/StudioDisplay"));
const DisplayRemote = lazy(() => import("./pages/coach/DisplayRemote"));

// Lazy load ChatBot
const ChatBot = lazy(() => import("./components/chat/ChatBot"));

// QueryClient is now defined at the top of the file with optimized settings

// Routes that should not show the standard navigation and footer
const STANDALONE_ROUTES = ['/new-year', '/intro', '/reset', '/ruckathon', '/auth', '/community-class', '/intake', '/kiosk', '/unsubscribe'];

// Portal routes bring their own shell (no standard nav/footer)
const PORTAL_PATH = /^\/(member|admin|coach)(\/|$)/;

const AppLayout = () => {
  const location = useLocation();
  useMetaPixel();
  useEffect(() => { captureAttribution(); }, []);
  const { isScrolled, isPastHeader } = useScrollDirection(100);
  const [isBannerVisible, setIsBannerVisible] = useState(false);
  const isHomePage = location.pathname === '/';

  // Redirect legacy blog query params to /insights
  const searchParams = new URLSearchParams(location.search);
  if (searchParams.has('blog') || searchParams.has('blogcategory')) {
    return <Navigate to="/insights" replace />;
  }
  const isStandalonePage = STANDALONE_ROUTES.includes(location.pathname);
  const hasCustomLayout = PORTAL_PATH.test(location.pathname);
  const hideNavFooter = isStandalonePage || hasCustomLayout;

  // Header becomes fixed only AFTER scrolling past it (for home page)
  const headerIsFixed = isHomePage ? isPastHeader : true;
  
  // Dynamic spacer height based on banner visibility
  const spacerHeight = isBannerVisible ? "h-[112px]" : "h-16";

  return (
    <>
      <ScrollToTop />
      <div className="flex flex-col min-h-screen">
        {!hideNavFooter && (
          <header 
            className={cn(
              "w-full z-50 transition-all duration-300",
              headerIsFixed 
                ? "fixed top-0 left-0 right-0" 
                : "relative"
            )}
          >
            <AnnouncementBanner onVisibilityChange={setIsBannerVisible} />
            <Navigation 
              transparent={false}
              isScrolled={isScrolled} 
            />
          </header>
        )}
        {/* Spacer when header becomes fixed (to prevent content jump) */}
        {!hideNavFooter && headerIsFixed && (
          <div className={spacerHeight} />
        )}
        {!hideNavFooter && !['/','/about','/schedule','/try-free-charleston','/intro'].includes(location.pathname) && <TodayClassesBanner />}
        <div className="flex-grow">
          <Suspense fallback={<div className="min-h-screen" />}>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Home bannerVisible={isBannerVisible} />} />
              <Route path="/about" element={<About />} />
              <Route path="/classes" element={<Classes />} />
              <Route path="/coaching" element={<Coaching />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/schedule" element={<Schedule />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/success-stories" element={<SuccessStories />} />
              <Route path="/faq" element={<FAQ />} />
              <Route path="/insights" element={<Insights />} />
              <Route path="/insights/:slug" element={<InsightPost />} />
              <Route path="/privacy" element={<Privacy />} />
              <Route path="/terms" element={<Terms />} />
              
              <Route path="/unsubscribe" element={<Unsubscribe />} />
              
            {/* Landing Pages */}
            <Route path="/new-year" element={<NewYearChallenge />} />
            <Route path="/intro" element={<ResetWeekAlt />} />
            <Route path="/reset" element={<Navigate to="/intro" replace />} />
            <Route path="/reset-week" element={<Navigate to="/intro" replace />} />
            <Route path="/ruckathon" element={<Ruckathon />} />
            <Route path="/welcome" element={<Welcome />} />
            <Route path="/community-class" element={<CommunityClass />} />
            <Route path="/intake" element={<Intake />} />
            
            {/* Local SEO Service Pages */}
            <Route path="/low-impact-fitness-charleston" element={<LowImpactFitnessCharleston />} />
            <Route path="/mobility-fitness-avondale" element={<Navigate to="/schedule" replace />} />
            <Route path="/strength-training-charleston" element={<StrengthTrainingCharleston />} />
            <Route path="/west-ashley-fitness" element={<WestAshleyFitness />} />
            <Route path="/try-free-charleston" element={<ResetWeekCharleston />} />
            <Route path="/reset-week-charleston" element={<Navigate to="/try-free-charleston" replace />} />
            
            {/* App surfaces share one Light/Dark scope. Each portal shell stays mounted while its screens change. */}
            <Route element={<AppThemeScope />}>
              <Route path="/auth" element={<Auth />} />
              <Route path="/kiosk" element={<ProtectedRoute requiredRoles={['front_desk', 'coach', 'admin']}><Kiosk /></ProtectedRoute>} />

              <Route path="/member" element={<ProtectedRoute><MemberLayout /></ProtectedRoute>}>
                <Route index element={<Navigate to="/member/dashboard" replace />} />
                <Route path="/member/dashboard" element={<MemberDashboard />} />
                <Route path="/member/billing" element={<MemberBilling />} />
                <Route path="/member/bookings" element={<MyBookings />} />
                <Route path="/member/profile" element={<MemberProfile />} />
                <Route path="/member/videos" element={<MemberVideos />} />
                <Route path="/member/videos/:id" element={<MemberVideoPlayer />} />
                <Route path="/member/contracts" element={<MemberContracts />} />
                <Route path="/member/workouts" element={<MemberWorkouts />} />
                <Route path="/member/checkin" element={<MemberCheckIn />} />
                <Route path="/member/challenges" element={<MemberChallenges />} />
                <Route path="/member/challenges/:id" element={<MemberChallengeDetail />} />
              </Route>
              {/* Follow-along workouts intentionally keep their distraction-free full screen. */}
              <Route path="/member/workouts/:planId/session" element={<ProtectedRoute><MemberWorkoutSession /></ProtectedRoute>} />

              {/* Coach and Owner share one shell, so switching modes changes only the screen. Owner screens keep their own admin check. */}
              <Route element={<ProtectedRoute requiredRoles={['coach', 'admin']}><StaffLayout /></ProtectedRoute>}>
              <Route path="/admin" element={<ProtectedRoute requiredRoles={['admin']}><Outlet /></ProtectedRoute>}>
                <Route index element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="/admin/dashboard" element={<AdminDashboard />} />
                <Route path="/admin/reports" element={<AdminRevenueReports />} />
                <Route path="/admin/launch" element={<AdminLaunch />} />
                <Route path="/admin/members" element={<AdminMembers />} />
                <Route path="/admin/members/:id" element={<AdminMemberDetail />} />
                <Route path="/admin/billing-settings" element={<AdminBillingSettings />} />
                <Route path="/admin/schedule" element={<AdminScheduleManager />} />
                <Route path="/admin/class-types" element={<AdminClassTypes />} />
                <Route path="/admin/exercises" element={<AdminExercises />} />
                <Route path="/admin/videos" element={<AdminVideos />} />
                <Route path="/admin/challenges" element={<AdminChallenges />} />
                <Route path="/admin/contracts" element={<AdminContracts />} />
                <Route path="/admin/messaging" element={<AdminMessagingMonitor />} />
                <Route path="/admin/promotions" element={<Promotions />} />
                <Route path="/admin/blog" element={<AdminBlog />} />
                <Route path="/admin/og-images" element={<AdminOGImages />} />
                <Route path="/admin/social-graphics" element={<AdminSocialGraphics />} />
                <Route path="/admin/social-generator" element={<Navigate to="/admin/social-graphics?tab=captions" replace />} />
                <Route path="/admin/email-sequences" element={<AdminEmailSequences />} />
                <Route path="/admin/notifications" element={<Navigate to="/admin/messaging" replace />} />
                <Route path="/admin/workout-builder" element={<Navigate to="/coach/templates" replace />} />
                <Route path="/admin/analytics" element={<Navigate to="/admin/reports" replace />} />
              </Route>

              <Route path="/coach">
                <Route index element={<Navigate to="/coach/dashboard" replace />} />
                <Route path="/coach/dashboard" element={<CoachDashboard />} />
                <Route path="/coach/members" element={<CoachMembers />} />
                <Route path="/coach/classes" element={<CoachClasses />} />
                <Route path="/coach/templates" element={<CoachTemplates />} />
                <Route path="/coach/templates/builder" element={<CoachTemplateBuilder />} />
                <Route path="/coach/templates/builder/:id" element={<CoachTemplateBuilder />} />
                <Route path="/coach/progress" element={<CoachProgress />} />
              </Route>
              </Route>
            </Route>

            {/* Studio screens stay full screen and always dark, outside the Light/Dark scope. */}
            <Route path="/coach/display" element={<ProtectedRoute darkSplash requiredRoles={['coach', 'admin']}><StudioDisplay /></ProtectedRoute>} />
            <Route path="/coach/display/:sessionId" element={<ProtectedRoute darkSplash requiredRoles={['coach', 'admin']}><StudioDisplay /></ProtectedRoute>} />
            <Route path="/coach/remote/:sessionId" element={<ProtectedRoute darkSplash requiredRoles={['coach', 'admin']}><DisplayRemote /></ProtectedRoute>} />

            {/* Legacy URL Redirects (Search Console fixes) */}
            <Route path="/personal-training" element={<Navigate to="/coaching" replace />} />
            <Route path="/group-fitness" element={<Navigate to="/classes" replace />} />
            <Route path="/meet-the-team" element={<Navigate to="/about" replace />} />
            <Route path="/videos" element={<Navigate to="/member/videos" replace />} />

              {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </div>
        {!hideNavFooter && <Footer />}
        {!hideNavFooter && (
          <Suspense fallback={null}>
            <ChatBot />
          </Suspense>
        )}
      </div>
      {!hideNavFooter && <ScrollToTopButton />}
      <MobileContactBar />
    </>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <LazyAuthProvider>
          <AppLayout />
        </LazyAuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
