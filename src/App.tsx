import { Suspense, lazy, useEffect, useState } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, useLocation, Navigate } from "react-router-dom";
import { LazyAuthProvider } from "@/contexts/LazyAuthContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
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

// Member portal
const MemberDashboard = lazy(() => import("./pages/member/Dashboard"));
const MemberBilling = lazy(() => import("./pages/member/Billing"));
const AdminBillingSettings = lazy(() => import("./pages/admin/BillingSettings"));
const AdminMessagingMonitor = lazy(() => import("./pages/admin/MessagingMonitor"));
const AdminRevenueReports = lazy(() => import("./pages/admin/RevenueReports"));
const AdminLaunch = lazy(() => import("./pages/admin/Launch"));
const MemberProfile = lazy(() => import("./pages/member/Profile"));
const MyBookings = lazy(() => import("./pages/member/MyBookings"));
const MemberVideos = lazy(() => import("./pages/member/Videos"));
const MemberVideoPlayer = lazy(() => import("./pages/member/VideoPlayer"));
const MemberContracts = lazy(() => import("./pages/member/Contracts"));
const MemberWorkouts = lazy(() => import("./pages/member/Workouts"));
const MemberWorkoutSession = lazy(() => import("./pages/member/WorkoutSession"));
const MemberCheckIn = lazy(() => import("./pages/member/CheckIn"));
const Kiosk = lazy(() => import("./pages/Kiosk"));
const Unsubscribe = lazy(() => import("./pages/Unsubscribe"));

// Admin pages
const SocialGenerator = lazy(() => import("./pages/admin/SocialGenerator"));
const Promotions = lazy(() => import("./pages/admin/Promotions"));
const AdminDashboard = lazy(() => import("./pages/admin/Dashboard"));
const AdminMembers = lazy(() => import("./pages/admin/Members"));
const AdminMemberDetail = lazy(() => import("./pages/admin/MemberDetail"));
const AdminScheduleManager = lazy(() => import("./pages/admin/ScheduleManager"));
const AdminClassTypes = lazy(() => import("./pages/admin/ClassTypes"));
const AdminVideos = lazy(() => import("./pages/admin/Videos"));
const AdminContracts = lazy(() => import("./pages/admin/Contracts"));
const AdminExercises = lazy(() => import("./pages/admin/Exercises"));
const CoachTemplateBuilder = lazy(() => import("./pages/coach/TemplateBuilder"));
const StudioDisplay = lazy(() => import("./pages/coach/StudioDisplay"));
const DisplayRemote = lazy(() => import("./pages/coach/DisplayRemote"));
const AdminBlog = lazy(() => import("./pages/admin/Blog"));
const AdminOGImages = lazy(() => import("./pages/admin/OGImages"));
const AdminSocialGraphics = lazy(() => import("./pages/admin/SocialGraphics"));
const AdminEmailSequences = lazy(() => import("./pages/admin/EmailSequences"));

// Coach pages
const CoachDashboard = lazy(() => import("./pages/coach/Dashboard"));
const CoachMembers = lazy(() => import("./pages/coach/Members"));
const CoachClasses = lazy(() => import("./pages/coach/Classes"));
const CoachTemplates = lazy(() => import("./pages/coach/Templates"));
const CoachProgress = lazy(() => import("./pages/coach/Progress"));

// Lazy load ChatBot
const ChatBot = lazy(() => import("./components/chat/ChatBot"));

// QueryClient is now defined at the top of the file with optimized settings

// Routes that should not show the standard navigation and footer
const STANDALONE_ROUTES = ['/new-year', '/intro', '/reset', '/ruckathon', '/auth', '/community-class', '/intake', '/kiosk', '/unsubscribe'];

// Route prefixes that use custom layouts (no standard nav/footer)
const CUSTOM_LAYOUT_PREFIXES = ['/member/', '/admin/', '/coach/'];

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
  const hasCustomLayout = CUSTOM_LAYOUT_PREFIXES.some(prefix => location.pathname.startsWith(prefix));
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
              
              {/* Auth Route */}
              <Route path="/auth" element={<Auth />} />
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
            
            {/* Member Portal (Protected) */}
            <Route path="/member" element={<Navigate to="/member/dashboard" replace />} />
            <Route path="/member/billing" element={<ProtectedRoute><MemberBilling /></ProtectedRoute>} />
            <Route path="/member/checkin" element={<ProtectedRoute><MemberCheckIn /></ProtectedRoute>} />
            <Route path="/kiosk" element={<ProtectedRoute requiredRoles={['front_desk', 'coach', 'admin']}><Kiosk /></ProtectedRoute>} />
            <Route path="/admin/billing-settings" element={<ProtectedRoute requiredRoles={['admin']}><AdminBillingSettings /></ProtectedRoute>} />
            <Route path="/admin/messaging" element={<ProtectedRoute requiredRoles={['admin']}><AdminMessagingMonitor /></ProtectedRoute>} />
            <Route path="/admin/reports" element={<ProtectedRoute requiredRoles={['admin']}><AdminRevenueReports /></ProtectedRoute>} />
            <Route path="/admin/launch" element={<ProtectedRoute requiredRoles={['admin']}><AdminLaunch /></ProtectedRoute>} />
            <Route path="/member/dashboard" element={
              <ProtectedRoute>
                <MemberDashboard />
              </ProtectedRoute>
            } />
            <Route path="/member/profile" element={
              <ProtectedRoute>
                <MemberProfile />
              </ProtectedRoute>
            } />
            <Route path="/member/bookings" element={
              <ProtectedRoute>
                <MyBookings />
              </ProtectedRoute>
            } />
            <Route path="/member/videos" element={
              <ProtectedRoute>
                <MemberVideos />
              </ProtectedRoute>
            } />
            <Route path="/member/videos/:id" element={
              <ProtectedRoute>
                <MemberVideoPlayer />
              </ProtectedRoute>
            } />
            <Route path="/member/contracts" element={
              <ProtectedRoute>
                <MemberContracts />
              </ProtectedRoute>
            } />
            <Route path="/member/workouts" element={
              <ProtectedRoute>
                <MemberWorkouts />
              </ProtectedRoute>
            } />
            <Route path="/member/workouts/:planId/session" element={
              <ProtectedRoute>
                <MemberWorkoutSession />
              </ProtectedRoute>
            } />
            
            {/* Admin Routes (Protected - Admin Only) */}
            <Route path="/admin/dashboard" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            } />
            <Route path="/admin/members" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminMembers />
              </ProtectedRoute>
            } />
            <Route path="/admin/members/:id" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminMemberDetail />
              </ProtectedRoute>
            } />
            <Route path="/admin/schedule" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminScheduleManager />
              </ProtectedRoute>
            } />
            <Route path="/admin/class-types" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminClassTypes />
              </ProtectedRoute>
            } />
            <Route path="/admin/social-generator" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <SocialGenerator />
              </ProtectedRoute>
            } />
            <Route path="/admin/promotions" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <Promotions />
              </ProtectedRoute>
            } />
            <Route path="/admin/videos" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminVideos />
              </ProtectedRoute>
            } />
            <Route path="/admin/notifications" element={<Navigate to="/admin/messaging" replace />} />
            <Route path="/admin/contracts" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminContracts />
              </ProtectedRoute>
            } />
            <Route path="/admin/exercises" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminExercises />
              </ProtectedRoute>
            } />
            <Route path="/admin/workout-builder" element={<Navigate to="/coach/templates" replace />} />
            <Route path="/admin/analytics" element={<Navigate to="/admin/reports" replace />} />
            <Route path="/admin/blog" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminBlog />
              </ProtectedRoute>
            } />
            <Route path="/admin/og-images" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminOGImages />
              </ProtectedRoute>
            } />
            <Route path="/admin/social-graphics" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminSocialGraphics />
              </ProtectedRoute>
            } />
            <Route path="/admin/email-sequences" element={
              <ProtectedRoute requiredRoles={['admin']}>
                <AdminEmailSequences />
              </ProtectedRoute>
            } />
            
            {/* Coach Routes (Protected - Coach and Admin) */}
            <Route path="/coach/dashboard" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <CoachDashboard />
              </ProtectedRoute>
            } />
            <Route path="/coach/members" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <CoachMembers />
              </ProtectedRoute>
            } />
            <Route path="/coach/classes" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <CoachClasses />
              </ProtectedRoute>
            } />
            <Route path="/coach/templates" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <CoachTemplates />
              </ProtectedRoute>
            } />
            <Route path="/coach/templates/builder" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <CoachTemplateBuilder />
              </ProtectedRoute>
            } />
            <Route path="/coach/templates/builder/:id" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <CoachTemplateBuilder />
              </ProtectedRoute>
            } />
            <Route path="/coach/display" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <StudioDisplay />
              </ProtectedRoute>
            } />
            <Route path="/coach/display/:sessionId" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <StudioDisplay />
              </ProtectedRoute>
            } />
            <Route path="/coach/remote/:sessionId" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <DisplayRemote />
              </ProtectedRoute>
            } />
            <Route path="/coach/progress" element={
              <ProtectedRoute requiredRoles={['coach', 'admin']}>
                <CoachProgress />
              </ProtectedRoute>
            } />
            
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
