import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Smartphone } from 'lucide-react';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';

/** RLS returns only sessions this staff member may control, including class handoffs. */
export function ActiveSessionLinks() {
  const { user, isAdmin, isCoach } = useAuth();
  const sessions = useQuery({
    queryKey: ['display-active-links', user?.id],
    enabled: Boolean(user && (isAdmin || isCoach)),
    staleTime: 15_000,
    refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('display_sessions').select('id,title,status').neq('status', 'ended').order('created_at', { ascending: false }).limit(5);
      if (error) throw error;
      return data ?? [];
    },
  });
  if (!(isAdmin || isCoach) || !sessions.data?.length) return null;
  return (
    <nav aria-label="Active studio sessions" className="mb-5 divide-y divide-border border-y border-border bg-surface-2 px-3">
      {sessions.data.map(session => (
        <div key={session.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
          <div className="min-w-0 flex-1 basis-40">
            <p className="app-kicker">{session.status === 'ready' ? 'Ready to start' : session.status === 'paused' ? 'Studio paused' : 'Live studio workout'}</p>
            <p className="break-words text-sm font-semibold">{session.title}</p>
          </div>
          <Button asChild variant="outline" className="min-h-11 shrink-0 normal-case tracking-normal">
            <Link to={`/coach/remote/${session.id}`}><Smartphone aria-hidden />Open remote</Link>
          </Button>
        </div>
      ))}
    </nav>
  );
}