import { createContext, useContext, useEffect, useState, ReactNode, useCallback, useRef } from 'react';
import { User, Session, SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';

type AppRole = 'admin' | 'coach' | 'front_desk' | 'member';
const ROLE_PRIORITY: AppRole[] = ['admin', 'coach', 'front_desk', 'member'];

interface Profile {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  avatar_url: string | null;
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: AppRole | null;
  isLoading: boolean;
  signUp: (email: string, password: string, firstName?: string, lastName?: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  isAdmin: boolean;
  isCoach: boolean;
  isMember: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Lazy-loaded Supabase client reference
let supabaseClient: SupabaseClient<Database> | null = null;

async function getSupabaseClient(): Promise<SupabaseClient<Database>> {
  if (!supabaseClient) {
    const { supabase } = await import('@/integrations/supabase/client');
    supabaseClient = supabase;
  }
  return supabaseClient;
}

export function LazyAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const initialized = useRef(false);
  const currentUserId = useRef<string | null | undefined>(undefined);
  const dataRequest = useRef(0);

  const fetchUserData = useCallback(async (userId: string, client: SupabaseClient<Database>) => {
    const request = ++dataRequest.current;
    try {
      const [profileResult, roleResult] = await Promise.all([
        client.from('profiles').select('id, email, first_name, last_name, phone, avatar_url').eq('id', userId).maybeSingle(),
        client.from('user_roles').select('role').eq('user_id', userId),
      ]);
      if (request !== dataRequest.current || currentUserId.current !== userId) return;
      if (roleResult.error) throw roleResult.error;
      setProfile(profileResult.data ?? null);
      const roleRows = roleResult.data;
      const held = new Set((roleRows ?? []).map(row => row.role as AppRole));
      const resolved = ROLE_PRIORITY.find(candidate => held.has(candidate));
      setRole(resolved ?? null);
    } catch (error) {
      console.error('Error fetching user data:', error);
    } finally {
      if (request === dataRequest.current && currentUserId.current === userId) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    let scheduled: number | undefined;

    const adoptSession = (next: Session | null, client: SupabaseClient<Database>) => {
      if (cancelled) return;
      const nextId = next?.user.id ?? null;
      setSession(next);
      setUser(next?.user ?? null);
      // Token refreshes must not replace a working screen with a splash.
      if (currentUserId.current === nextId) return;
      currentUserId.current = nextId;
      ++dataRequest.current; // Discard requests belonging to a previous account.
      setProfile(null);
      setRole(null);
      setIsLoading(Boolean(nextId));
      if (nextId) window.setTimeout(() => { if (!cancelled && currentUserId.current === nextId) void fetchUserData(nextId, client); }, 0);
    };

    // Defer Supabase initialization until browser is idle to reduce unused JS on initial load
    const initAuth = async () => {
      const client = await getSupabaseClient();
      if (cancelled) return;
      
      // Set up auth state listener
      const { data: { subscription } } = client.auth.onAuthStateChange(
        (_event, next) => adoptSession(next, client)
      );
      unsubscribe = () => subscription.unsubscribe();

      // Check for existing session
      const { data: { session } } = await client.auth.getSession();
      if (currentUserId.current === undefined) adoptSession(session, client);
    };

    // Delay auth init until after the browser is idle to avoid blocking LCP
    const scheduleInit = () => {
      if (typeof window.requestIdleCallback === 'function') {
        scheduled = window.requestIdleCallback(() => { void initAuth(); }, { timeout: 2000 });
      } else {
        scheduled = window.setTimeout(() => { void initAuth(); }, 1000);
      }
    };

    // If on an auth-required page, init immediately; otherwise defer
    const needsAuthNow = window.location.pathname.startsWith('/member/') || 
                          window.location.pathname.startsWith('/admin/') || 
                          window.location.pathname.startsWith('/coach/') ||
                          window.location.pathname === '/kiosk' ||
                          window.location.pathname === '/auth';
    if (needsAuthNow) {
      initAuth();
    } else {
      scheduleInit();
    }
    return () => {
      cancelled = true;
      unsubscribe?.();
      if (scheduled !== undefined) {
        if ('cancelIdleCallback' in window) window.cancelIdleCallback(scheduled);
        window.clearTimeout(scheduled);
      }
      // Invalidate the latest request, not the generation captured at effect setup.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++dataRequest.current;
      currentUserId.current = undefined;
      initialized.current = false;
    };
  }, [fetchUserData]);

  const signUp = useCallback(async (email: string, password: string, firstName?: string, lastName?: string) => {
    const client = await getSupabaseClient();
    const redirectUrl = `${window.location.origin}/`;
    
    const { error } = await client.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          first_name: firstName,
          last_name: lastName,
        }
      }
    });
    
    return { error: error as Error | null };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const client = await getSupabaseClient();
    const { error } = await client.auth.signInWithPassword({
      email,
      password,
    });
    
    return { error: error as Error | null };
  }, []);

  const signOut = useCallback(async () => {
    const client = await getSupabaseClient();
    await client.auth.signOut();
    setProfile(null);
    setRole(null);
  }, []);

  const value = {
    user,
    session,
    profile,
    role,
    isLoading,
    signUp,
    signIn,
    signOut,
    isAdmin: role === 'admin',
    isCoach: role === 'coach',
    isMember: role === 'member',
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
