import { BrandWordmark } from "@/components/BrandWordmark";
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useStaffMode } from '@/hooks/useStaffMode';
import { useAppInstall } from '@/hooks/useAppInstall';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { SEO } from '@/components/SEO';
import { Loader2, ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { WithTip } from '@/components/ui/info-tip';
import { AppearanceControl } from '@/components/theme/AppearanceControl';
import studioPhoto from '@/assets/drake-studio-login.webp.asset.json';
import { z } from 'zod';
import { trackMetaEvent } from '@/hooks/useMetaPixel';
import { clearAuthDestination, readAuthDestination, safeAuthDestination } from '@/lib/authDestination';

const emailSchema = z.string().trim().email('Please enter a valid email address');
const passwordSchema = z.string().min(6, 'Password must be at least 6 characters');

export default function Auth() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, signIn, signUp, isLoading: authLoading } = useAuth();
  const { isStaff, defaultHomePath, isLoading: staffModeLoading } = useStaffMode();
  const { installed } = useAppInstall();
  
  const [isLoading, setIsLoading] = useState(false);
  const submitting = useRef(false);
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  // An activation invite opens the sign-up form with the invited email filled in.
  const [searchParams] = useSearchParams();
  const invitedEmail = (searchParams.get('email') ?? '').trim().slice(0, 254);
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>(searchParams.get('mode') === 'signup' ? 'signup' : 'login');
  
  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState<{ field?: 'email' | 'password'; message: string } | null>(null);
  
  // Signup form state
  const [signupEmail, setSignupEmail] = useState(invitedEmail);
  const [signupPassword, setSignupPassword] = useState('');
  const [signupFirstName, setSignupFirstName] = useState('');
  const [signupLastName, setSignupLastName] = useState('');
  const [signupError, setSignupError] = useState<{ field?: 'firstName' | 'email' | 'password'; message: string } | null>(null);

  // Get the intended destination
  const from = (location.state as { from?: { pathname: string; search?: string; hash?: string } } | null)?.from;
  const [explicitFrom] = useState(() => safeAuthDestination(from ? `${from.pathname}${from.search ?? ''}${from.hash ?? ''}` : null) ?? readAuthDestination());
  const returningToRemote = explicitFrom?.startsWith('/coach/remote/');

  // Redirect if already logged in
  useEffect(() => {
    if (user && !authLoading) {
      if (explicitFrom) {
        clearAuthDestination();
        navigate(explicitFrom, { replace: true });
        return;
      }
      if (isStaff) {
        if (!staffModeLoading) navigate(defaultHomePath, { replace: true });
        return;
      }
      navigate('/member/dashboard', { replace: true });
    }
  }, [user, authLoading, isStaff, staffModeLoading, defaultHomePath, navigate, explicitFrom]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    setLoginError(null);
    
    // Validate inputs
    const emailResult = emailSchema.safeParse(loginEmail);
    if (!emailResult.success) {
      const message = emailResult.error.errors[0].message;
      setLoginError({ field: 'email', message });
      toast.error(message);
      return;
    }
    
    const passwordResult = passwordSchema.safeParse(loginPassword);
    if (!passwordResult.success) {
      const message = passwordResult.error.errors[0].message;
      setLoginError({ field: 'password', message });
      toast.error(message);
      return;
    }

    submitting.current = true;
    setIsLoading(true);
    try {
    const { error } = await signIn(loginEmail.trim(), loginPassword);
    
    if (error) {
      const message = error.message.includes('Invalid login credentials')
        ? 'Invalid email or password. Please try again.'
        : error.message;
      setLoginError({ message });
      toast.error(message);
      setIsLoading(false);
      return;
    }
    
    toast.success('Welcome back!');
    // Navigation handled by useEffect
    } catch {
      const message = 'Unable to sign in. Please try again.';
      setLoginError({ message }); toast.error(message);
    } finally { submitting.current = false; setIsLoading(false); }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;
    setSignupError(null);
    
    // Validate inputs
    const emailResult = emailSchema.safeParse(signupEmail);
    if (!emailResult.success) {
      const message = emailResult.error.errors[0].message;
      setSignupError({ field: 'email', message });
      toast.error(message);
      return;
    }
    
    const passwordResult = passwordSchema.safeParse(signupPassword);
    if (!passwordResult.success) {
      const message = passwordResult.error.errors[0].message;
      setSignupError({ field: 'password', message });
      toast.error(message);
      return;
    }

    if (!signupFirstName.trim()) {
      const message = 'Please enter your first name';
      setSignupError({ field: 'firstName', message });
      toast.error(message);
      return;
    }

    submitting.current = true;
    setIsLoading(true);
    try {
    const { error } = await signUp(
      signupEmail.trim(), 
      signupPassword, 
      signupFirstName.trim(), 
      signupLastName.trim()
    );
    
    if (error) {
      if (error.message.includes('already registered')) {
        const message = 'This email is already registered. Please log in instead.';
        setLoginError({ field: 'email', message });
        toast.error(message);
        setActiveTab('login');
        setLoginEmail(signupEmail);
      } else {
        setSignupError({ message: error.message });
        toast.error(error.message);
      }
      setIsLoading(false);
      return;
    }
    
    trackMetaEvent('CompleteRegistration', { content_name: 'Member Signup' });
    toast.success('Account created successfully! Welcome to Drake Fitness.');
    // Navigation handled by useEffect
    } catch {
      const message = 'Unable to create your account. Please try again.';
      setSignupError({ message }); toast.error(message);
    } finally { submitting.current = false; setIsLoading(false); }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <>
      <SEO 
        title="Member Login" 
        description="Sign in to your Drake Fitness member account to book classes, view your schedule, and track your progress."
        canonical="https://www.drake.fitness/auth"
      />
      
      <main className="auth-arrival touch-comfort relative isolate min-h-dvh bg-background text-foreground">
        <div className="auth-photo pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden="true">
          <img src={studioPhoto.url} alt="" className="h-full w-full object-cover" fetchPriority="high" />
        </div>
        <header className="auth-topbar absolute inset-x-0 top-0 z-10 flex items-center justify-end gap-3">
          {!installed && <Link to="/" className="auth-site-link mr-auto inline-flex min-h-12 items-center gap-2 rounded-md bg-background/95 px-3 text-sm font-medium text-foreground transition-colors hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Back to Drake Fitness</span>
            <span className="sr-only sm:hidden">Back to Drake Fitness</span>
          </Link>}
          <AppearanceControl compact className="shrink-0" />
        </header>
        <div className="auth-composition">
          <section className="auth-statement hidden lg:block" aria-label="Drake Fitness studio">
            <p className="mb-4 text-sm font-medium">Charleston, South Carolina</p>
            <p className="font-hero text-5xl uppercase leading-[1.08] xl:text-6xl">Move strong.<br />Live pain free.</p>
            <div className="mt-6 h-1 w-12 bg-accent" />
          </section>
          <section className="auth-form-area min-w-0" aria-labelledby="auth-title">
            <div className="mb-6">
              <p className="app-kicker mb-2">{returningToRemote ? 'Studio Remote' : 'Member Portal'}</p>
              <h1 id="auth-title"><BrandWordmark className="w-full max-w-80" /></h1>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                {returningToRemote ? 'Sign in with your staff account to return to this workout.' : activeTab === 'login' ? 'Welcome back. Your next strong day starts here.' : 'Your next chapter starts here.'}
              </p>
            </div>
              <Tabs value={activeTab} onValueChange={(v) => { setActiveTab(v as 'login' | 'signup'); setLoginError(null); setSignupError(null); }}>
                <TabsList className="mb-5 grid w-full grid-cols-2 rounded-md border border-border bg-muted p-1">
                  <TabsTrigger className="rounded-sm border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-highlight data-[state=active]:font-semibold data-[state=active]:text-highlight-foreground data-[state=active]:shadow-none" value="login" disabled={isLoading}>Sign In</TabsTrigger>
                  <TabsTrigger className="rounded-sm border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-highlight data-[state=active]:font-semibold data-[state=active]:text-highlight-foreground data-[state=active]:shadow-none" value="signup" disabled={isLoading}>Create Account</TabsTrigger>
                </TabsList>
                
                <TabsContent value="login">
                  <form onSubmit={handleLogin} className="space-y-4" aria-busy={isLoading} noValidate>
                    <div className="space-y-2">
                      <Label htmlFor="login-email">Email</Label>
                      <Input
                        className="auth-input"
                        id="login-email"
                        type="email"
                        value={loginEmail}
                        onChange={(e) => { setLoginEmail(e.target.value); if (loginError) setLoginError(null); }}
                        required
                        disabled={isLoading}
                        autoComplete="email"
                        aria-invalid={loginError?.field === 'email' || (!loginError?.field && Boolean(loginError))}
                        aria-describedby={loginError ? 'login-form-error' : undefined}
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="login-password">Password</Label>
                      <div className="relative">
                      <Input
                        id="login-password"
                        className="auth-input pr-14"
                        type={showLoginPassword ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={(e) => { setLoginPassword(e.target.value); if (loginError) setLoginError(null); }}
                        required
                        disabled={isLoading}
                        autoComplete="current-password"
                        aria-invalid={loginError?.field === 'password' || (!loginError?.field && Boolean(loginError))}
                        aria-describedby={loginError ? 'login-form-error' : undefined}
                      />
                        <WithTip tip={showLoginPassword ? 'Hide password' : 'Show password'}>
                          <Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1/2 h-11 w-11 -translate-y-1/2 text-muted-foreground" aria-label={showLoginPassword ? 'Hide password' : 'Show password'} aria-pressed={showLoginPassword} disabled={isLoading} onClick={() => setShowLoginPassword(value => !value)}>
                            {showLoginPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                          </Button>
                        </WithTip>
                      </div>
                    </div>
                    
                    <Button type="submit" className="auth-submit h-12 w-full rounded-md bg-focal text-focal-foreground hover:bg-focal/90" loading={isLoading} loadingText="Signing in…">
                      Sign In <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <div id="login-form-error" role="alert" aria-live="assertive" className="min-h-5 text-sm font-medium text-destructive">
                      {loginError?.message ?? ''}
                    </div>
                  </form>
                </TabsContent>
                
                <TabsContent value="signup">
                  <form onSubmit={handleSignup} className="space-y-4" aria-busy={isLoading} noValidate>
                    {invitedEmail && <p className="rounded-lg bg-muted p-3 text-sm">Create your account with <strong>{invitedEmail}</strong> so we can match your PunchPass membership.</p>}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="signup-firstname">First Name</Label>
                        <Input
                        className="auth-input"
                          id="signup-firstname"
                          type="text"
                          value={signupFirstName}
                          onChange={(e) => { setSignupFirstName(e.target.value); if (signupError) setSignupError(null); }}
                          required
                          disabled={isLoading}
                          autoComplete="given-name"
                          aria-invalid={signupError?.field === 'firstName'}
                          aria-describedby={signupError?.field === 'firstName' ? 'signup-form-error' : undefined}
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="signup-lastname">Last Name</Label>
                        <Input
                        className="auth-input"
                          id="signup-lastname"
                          type="text"
                          value={signupLastName}
                          onChange={(e) => setSignupLastName(e.target.value)}
                          disabled={isLoading}
                          autoComplete="family-name"
                        />
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="signup-email">Email</Label>
                      <Input
                        className="auth-input"
                        id="signup-email"
                        type="email"
                        value={signupEmail}
                        onChange={(e) => { setSignupEmail(e.target.value); if (signupError) setSignupError(null); }}
                        required
                        disabled={isLoading}
                        autoComplete="email"
                        aria-invalid={signupError?.field === 'email'}
                        aria-describedby={signupError?.field === 'email' ? 'signup-form-error' : undefined}
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="signup-password">Password</Label>
                      <div className="relative">
                      <Input
                        id="signup-password"
                        className="auth-input pr-14"
                        type={showSignupPassword ? 'text' : 'password'}
                        value={signupPassword}
                        onChange={(e) => { setSignupPassword(e.target.value); if (signupError) setSignupError(null); }}
                        required
                        disabled={isLoading}
                        autoComplete="new-password"
                        minLength={6}
                        aria-invalid={signupError?.field === 'password'}
                        aria-describedby={signupError?.field === 'password' ? 'signup-password-hint signup-form-error' : 'signup-password-hint'}
                      />
                        <WithTip tip={showSignupPassword ? 'Hide password' : 'Show password'}>
                          <Button type="button" variant="ghost" size="icon" className="absolute right-1 top-1/2 h-11 w-11 -translate-y-1/2 text-muted-foreground" aria-label={showSignupPassword ? 'Hide password' : 'Show password'} aria-pressed={showSignupPassword} disabled={isLoading} onClick={() => setShowSignupPassword(value => !value)}>
                            {showSignupPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                          </Button>
                        </WithTip>
                      </div>
                      <p id="signup-password-hint" className="text-xs text-muted-foreground">
                        Must be at least 6 characters
                      </p>
                    </div>
                    
                    <Button type="submit" className="auth-submit h-12 w-full rounded-md bg-focal text-focal-foreground hover:bg-focal/90" loading={isLoading} loadingText="Creating account…">
                      Create Account <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                    <div id="signup-form-error" role="alert" aria-live="assertive" className="min-h-5 text-sm font-medium text-destructive">
                      {signupError?.message ?? ''}
                    </div>
                  </form>
                </TabsContent>
              </Tabs>
            <footer className="mt-6 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
              <p>
                By signing in, you agree to our{' '}
                <Link to="/terms" className="underline hover:text-foreground">Terms</Link>
                {' '}and{' '}
                <Link to="/privacy" className="underline hover:text-foreground">Privacy Policy</Link>
              </p>
            </footer>
          </section>
        </div>
      </main>
    </>
  );
}
