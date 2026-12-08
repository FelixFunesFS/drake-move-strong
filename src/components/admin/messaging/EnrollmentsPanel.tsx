import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pause, Play, UserMinus, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { formatStudio } from '@/lib/studioTime';
import { EnrollMemberDialog } from './SequenceDialogs';

interface Enrollment {
  id: string; status: string; current_step: number; next_send_at: string; enrolled_at: string; stop_reason: string | null; completed_at: string | null;
  message_sequences: { name: string } | null; profiles: { first_name: string | null; last_name: string | null; email: string } | null;
}
const when = (value: string) => formatStudio(value, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const person = (row: Enrollment) => `${row.profiles?.first_name ?? ''} ${row.profiles?.last_name ?? ''}`.trim() || row.profiles?.email || 'Member';

export default function EnrollmentsPanel() {
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const enrollments = useQuery({
    queryKey: ['sequence-enrollments'],
    queryFn: async () => {
      const { data, error } = await supabase.from('sequence_enrollments')
        .select('id,status,current_step,next_send_at,enrolled_at,stop_reason,completed_at,message_sequences(name),profiles(first_name,last_name,email)')
        .order('enrolled_at', { ascending: false }).limit(200);
      if (error) throw error;
      return (data ?? []) as unknown as Enrollment[];
    },
  });
  const change = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'pause' | 'resume' | 'remove' }) => {
      const patch = action === 'pause' ? { status: 'paused' } : action === 'resume' ? { status: 'active' } : { status: 'cancelled', stop_reason: 'Removed by admin', completed_at: new Date().toISOString() };
      const { error } = await supabase.from('sequence_enrollments').update(patch).eq('id', id);
      if (error) throw error;
      return action;
    },
    onSuccess: action => { toast.success(action === 'pause' ? 'Paused for this member' : action === 'resume' ? 'Resumed' : 'Member removed from the sequence'); void queryClient.invalidateQueries({ queryKey: ['sequence-enrollments'] }); void queryClient.invalidateQueries({ queryKey: ['message-sequences'] }); },
    onError: (error: Error) => toast.error(error.message),
  });

  if (enrollments.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading enrollments" /></div>;
  if (enrollments.isError) return <p role="alert" className="text-destructive">{(enrollments.error as Error).message}</p>;
  const current = (enrollments.data ?? []).filter(row => ['active', 'paused'].includes(row.status));
  const finished = (enrollments.data ?? []).filter(row => !['active', 'paused'].includes(row.status)).slice(0, 30);

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-hero text-lg uppercase">In a sequence now ({current.length})</h3>
          <Button onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" />Add a member</Button>
        </div>
        {current.length === 0 ? <Card><CardContent className="py-8 text-center text-muted-foreground">Nobody is in a sequence right now. Members are enrolled automatically when they sign up, attend intro classes, miss a payment or cancel. You can also add one by hand.</CardContent></Card> : (
          <ul className="divide-y rounded-lg border bg-card">
            {current.map(row => (
              <li key={row.id} className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{person(row)} <Badge variant={row.status === 'paused' ? 'secondary' : 'default'} className="ml-1">{row.status === 'paused' ? 'Paused' : 'Active'}</Badge></div>
                  <p className="text-sm text-muted-foreground">{row.message_sequences?.name} · step {row.current_step + 1} · {row.status === 'paused' ? 'on hold' : `next email ${when(row.next_send_at)}`}</p>
                </div>
                <div className="flex gap-2">
                  {row.status === 'paused'
                    ? <Button loading={change.isPending && change.variables?.id === row.id && change.variables?.action === 'resume'} loadingText="Updating…" size="sm" variant="outline" disabled={change.isPending} onClick={() => change.mutate({ id: row.id, action: 'resume' })}><Play className="h-4 w-4" />Resume</Button>
                    : <Button loading={change.isPending && change.variables?.id === row.id && change.variables?.action === 'pause'} loadingText="Updating…" size="sm" variant="outline" disabled={change.isPending} onClick={() => change.mutate({ id: row.id, action: 'pause' })}><Pause className="h-4 w-4" />Pause</Button>}
                  <Button loading={change.isPending && change.variables?.id === row.id && change.variables?.action === 'remove'} loadingText="Removing…" size="sm" variant="ghost" className="text-destructive" disabled={change.isPending} onClick={() => change.mutate({ id: row.id, action: 'remove' })}><UserMinus className="h-4 w-4" />Remove</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {finished.length > 0 && (
        <section className="space-y-3">
          <h3 className="font-hero text-lg uppercase">Recently finished</h3>
          <ul className="divide-y rounded-lg border bg-card text-sm">
            {finished.map(row => (
              <li key={row.id} className="flex flex-col gap-1 p-3 sm:flex-row sm:items-center sm:justify-between">
                <span><span className="font-medium">{person(row)}</span> · {row.message_sequences?.name}</span>
                <span className="text-muted-foreground">{row.status === 'completed' ? 'Finished every step' : row.stop_reason ?? 'Stopped'}{row.completed_at ? ` · ${when(row.completed_at)}` : ''}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <EnrollMemberDialog open={adding} onOpenChange={setAdding} />
    </div>
  );
}
