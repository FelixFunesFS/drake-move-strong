import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Send } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { formatStudioDate } from '@/lib/studioTime';

const statusLabel: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  in_review: { label: 'Your review', variant: 'outline' },
  pending_owner: { label: 'Waiting on David', variant: 'secondary' },
  changes_requested: { label: 'Changes requested', variant: 'destructive' },
  approved: { label: 'Approved', variant: 'default' },
};

/** Weekly editions: internal review → David's one-click approval → scheduled Thursday post. */
export function EditorialQueue() {
  const queryClient = useQueryClient();
  const { data = [], isError, refetch } = useQuery({
    queryKey: ['editorial-editions'],
    queryFn: async () => {
      const { data, error } = await supabase.from('editorial_editions').select('id,status,title,source,owner_note,scheduled_for,reviewer_email,created_at').neq('status', 'archived').order('created_at', { ascending: false }).limit(8);
      if (error) throw error;
      return data;
    },
  });
  const send = useMutation({
    mutationFn: async (editionId: string) => {
      const { data, error } = await supabase.functions.invoke('editorial-approval', { body: { action: 'submit', editionId } });
      if (error || data?.error) throw new Error(data?.error ?? 'The approval email could not be sent.');
      return data as { to: string; scheduledFor: string };
    },
    onSuccess: data => { toast.success(`Sent to ${data.to} for approval`); queryClient.invalidateQueries({ queryKey: ['editorial-editions'] }); },
    onError: error => toast.error(error instanceof Error ? error.message : 'Could not send'),
  });
  const preview = useMutation({
    mutationFn: async (editionId: string) => {
      const { data, error } = await supabase.functions.invoke('editorial-approval', { body: { action: 'preview_email', editionId } });
      if (error || data?.error) throw new Error(data?.error ?? 'The preview email could not be sent.');
      return data as { to: string };
    },
    onSuccess: data => toast.success(`Preview sent to ${data.to}`),
    onError: error => toast.error(error instanceof Error ? error.message : 'Could not send preview'),
  });
  if (isError) return <p className="text-sm text-destructive">Approval queue unavailable. <button className="underline" onClick={() => refetch()}>Retry</button></p>;
  if (!data.length) return <section aria-labelledby="queue-title" className="rounded-lg border border-border bg-card p-4 text-foreground"><h2 id="queue-title" className="font-heading text-lg">Approval queue</h2><p className="mt-1 text-sm text-muted-foreground">A new edition is drafted every Tuesday morning. Add your own from the editorial studio.</p></section>;
  return <section aria-labelledby="queue-title" className="rounded-lg border border-border bg-card p-4 text-foreground">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="queue-title" className="font-heading text-lg">Approval queue</h2><p className="text-xs text-muted-foreground">Drafted Tuesdays · David approves · live Thursdays 9 AM</p></div>
    <ul className="mt-3 divide-y divide-border">
      {data.map(item => { const s = statusLabel[item.status] ?? statusLabel.in_review; const pending = send.isPending && send.variables === item.id;
        return <li key={item.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0"><p className="break-words font-medium">{item.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Badge variant={s.variant}>{s.label}</Badge>{item.source === 'weekly' && <span>Weekly auto-draft</span>}{item.scheduled_for && <span className="inline-flex items-center gap-1"><CalendarCheck className="h-3 w-3" />{formatStudioDate(item.scheduled_for)}</span>}</div>
            {item.owner_note && <p className="mt-1 text-sm text-muted-foreground">David: “{item.owner_note}”</p>}</div>
          <div className="flex shrink-0 flex-wrap gap-2"><Button size="sm" variant="outline" loading={preview.isPending && preview.variables === item.id} loadingText="Sending…" disabled={preview.isPending} onClick={() => preview.mutate(item.id)}>Email preview to Envision</Button>
          {item.status !== 'approved' && <Button size="sm" variant={item.status === 'pending_owner' ? 'outline' : 'default'} loading={pending} loadingText="Sending…" disabled={send.isPending} onClick={() => send.mutate(item.id)}><Send className="h-4 w-4" />{item.status === 'pending_owner' ? 'Resend to David' : 'Send to David'}</Button>}</div>
        </li>; })}
    </ul>
  </section>;
}
