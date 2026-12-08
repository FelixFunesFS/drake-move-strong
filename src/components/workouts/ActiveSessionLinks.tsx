import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Smartphone } from 'lucide-react';
import { useAuth } from '@/contexts/LazyAuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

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
    <nav aria-label="Active studio sessions" className="mb-4 border-y border-border bg-surface-2 px-3">
      <Accordion type="single" collapsible>
        <AccordionItem value="sessions" className="border-0">
          <AccordionTrigger className="gap-2 py-3 text-left"><span className="flex min-w-0 items-center gap-2 text-sm"><Smartphone className="h-4 w-4 shrink-0" aria-hidden /><span>Studio remote</span><span className="text-xs text-muted-foreground">{sessions.data.length} open</span></span></AccordionTrigger>
          <AccordionContent>
            <ul className="divide-y divide-border">
              {sessions.data.map(session => <li key={session.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1"><p className="app-kicker">{session.status === 'ready' ? 'Ready to start' : session.status === 'paused' ? 'Studio paused' : 'Live studio workout'}</p><p className="break-words text-sm font-semibold">{session.title}</p></div>
                <Button asChild variant="outline" className="min-h-11 shrink-0 normal-case tracking-normal"><Link to={`/coach/remote/${session.id}`} aria-label={`Open remote for ${session.title}`}>Open<Smartphone aria-hidden /></Link></Button>
              </li>)}
            </ul>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </nav>
  );
}
