import { useState, useEffect } from 'react';
import { useNavigate, useLocation, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/LazyAuthContext';
import { useStaffMode } from '@/hooks/useStaffMode';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { toast } from 'sonner';
import { SEO } from '@/components/SEO';
import { Loader2, ArrowLeft } from 'lucide-react';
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
  
  const [isLoading, setIsLoading] = useState(false);
  // An activation invite opens the sign-up form with the invited email filled in.
  const [searchParams] = useSearchParams();
  const invitedEmail = (searchParams.get('email') ?? '').trim().slice(0, 254);
  const [activeTab, setActiveTab] = useState<'login' | 'signup'>(searchParams.get('mode') === 'signup' ? 'signup' : 'login');
  
  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  
  // Signup form state
  const [signupEmail, setSignupEmail] = useState(invitedEmail);
  const [signupPassword, setSignupPassword] = useState('');
  const [signupFirstName, setSignupFirstName] = useState('');
  const [signupLastName, setSignupLastName] = useState('');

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
    
    // Validate inputs
    const emailResult = emailSchema.safeParse(loginEmail);
    if (!emailResult.success) {
      toast.error(emailResult.error.errors[0].message);
      return;
    }
    
    const passwordResult = passwordSchema.safeParse(loginPassword);
    if (!passwordResult.success) {
      toast.error(passwordResult.error.errors[0].message);
      return;
    }

    setIsLoading(true);
    
    const { error } = await signIn(loginEmail.trim(), loginPassword);
    
    if (error) {
      if (error.message.includes('Invalid login credentials')) {
        toast.error('Invalid email or password. Please try again.');
      } else {
        toast.error(error.message);
      }
      setIsLoading(false);
      return;
    }
    
    toast.success('Welcome back!');
    // Navigation handled by useEffect
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate inputs
    const emailResult = emailSchema.safeParse(signupEmail);
    if (!emailResult.success) {
      toast.error(emailResult.error.errors[0].message);
      return;
    }
    
    const passwordResult = passwordSchema.safeParse(signupPassword);
    if (!passwordResult.success) {
      toast.error(passwordResult.error.errors[0].message);
      return;
    }

    if (!signupFirstName.trim()) {
      toast.error('Please enter your first name');
      return;
    }

    setIsLoading(true);
    
    const { error } = await signUp(
      signupEmail.trim(), 
      signupPassword, 
      signupFirstName.trim(), 
      signupLastName.trim()
    );
    
    if (error) {
      if (error.message.includes('already registered')) {
        toast.error('This email is already registered. Please log in instead.');
        setActiveTab('login');
        setLoginEmail(signupEmail);
      } else {
        toast.error(error.message);
      }
      setIsLoading(false);
      return;
    }
    
    trackMetaEvent('CompleteRegistration', { content_name: 'Member Signup' });
    toast.success('Account created successfully! Welcome to Drake Fitness.');
    // Navigation handled by useEffect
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
      
      <main className="touch-comfort flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-12 text-foreground">
        <div className="w-full max-w-md">
          {/* Back to Home */}
          <Link 
            to="/" 
            className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-4 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Drake Fitness
          </Link>

          <Card className="shadow-card">
            <CardHeader className="text-center">
              <CardTitle className="font-hero text-2xl uppercase">{returningToRemote ? 'Studio Remote' : 'Member Portal'}</CardTitle>
              <CardDescription>
                {returningToRemote ? 'Sign in with your staff account to return to this workout.' : 'Sign in to book classes and manage your membership'}
              </CardDescription>
            </CardHeader>
            
            <CardContent>
              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'login' | 'signup')}>
                <TabsList className="grid w-full grid-cols-2 mb-6">
                  <TabsTrigger value="login">Sign In</TabsTrigger>
                  <TabsTrigger value="signup">Create Account</TabsTrigger>
                </TabsList>
                
                <TabsContent value="login">
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="login-email">Email</Label>
                      <Input
                        id="login-email"
                        type="email"
                        placeholder="you@example.com"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                        disabled={isLoading}
                        autoComplete="email"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="login-password">Password</Label>
                      <Input
                        id="login-password"
                        type="password"
                        placeholder="••••••••"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                        disabled={isLoading}
                        autoComplete="current-password"
                      />
                    </div>
                    
                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Signing in...
                        </>
                      ) : (
                        'Sign In'
                      )}
                    </Button>
                  </form>
                </TabsContent>
                
                <TabsContent value="signup">
                  <form onSubmit={handleSignup} className="space-y-4">
                    {invitedEmail && <p className="rounded-lg bg-muted p-3 text-sm">Create your account with <strong>{invitedEmail}</strong> so we can match your PunchPass membership.</p>}
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="signup-firstname">First Name</Label>
                        <Input
                          id="signup-firstname"
                          type="text"
                          placeholder="John"
                          value={signupFirstName}
                          onChange={(e) => setSignupFirstName(e.target.value)}
                          required
                          disabled={isLoading}
                          autoComplete="given-name"
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="signup-lastname">Last Name</Label>
                        <Input
                          id="signup-lastname"
                          type="text"
                          placeholder="Doe"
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
                        id="signup-email"
                        type="email"
                        placeholder="you@example.com"
                        value={signupEmail}
                        onChange={(e) => setSignupEmail(e.target.value)}
                        required
                        disabled={isLoading}
                        autoComplete="email"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label htmlFor="signup-password">Password</Label>
                      <Input
                        id="signup-password"
                        type="password"
                        placeholder="••••••••"
                        value={signupPassword}
                        onChange={(e) => setSignupPassword(e.target.value)}
                        required
                        disabled={isLoading}
                        autoComplete="new-password"
                        minLength={6}
                      />
                      <p className="text-xs text-muted-foreground">
                        Must be at least 6 characters
                      </p>
                    </div>
                    
                    <Button type="submit" className="w-full" disabled={isLoading}>
                      {isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Creating account...
                        </>
                      ) : (
                        'Create Account'
                      )}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </CardContent>
            
            <CardFooter className="flex flex-col text-center text-sm text-muted-foreground">
              <p>
                By signing in, you agree to our{' '}
                <Link to="/terms" className="underline hover:text-foreground">Terms</Link>
                {' '}and{' '}
                <Link to="/privacy" className="underline hover:text-foreground">Privacy Policy</Link>
              </p>
            </CardFooter>
          </Card>
        </div>
      </main>
    </>
  );
}
