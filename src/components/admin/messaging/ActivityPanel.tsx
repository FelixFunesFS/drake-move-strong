import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, RefreshCw, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';

const when = (value: string) => formatStudio(value, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const tone = (status: string): 'default' | 'secondary' | 'destructive' | 'outline' => status === 'sent' || status === 'processed' ? 'default' : status === 'failed' ? 'destructive' : status === 'suppressed' || status === 'skipped' ? 'secondary' : 'outline';
const REASON: Record<string, string> = {
  email_reminders_off: 'Member turned reminders off', email_marketing_unsubscribed: 'Member unsubscribed', missing_recipient: 'No email address',
  booking_no_longer_active: 'Booking was cancelled', class_not_running: 'Class no longer running', payment_resolved: 'Payment already resolved',
  balance_settled: 'Balance already paid', sequence_stopped: 'Sequence stopped', not_renewing: 'Membership not renewing', template_off: 'Email switched off', no_template: 'Internal event',
};

export default function ActivityPanel() {
  const queryClient = useQueryClient();
  const activity = useQuery({
    queryKey: ['messaging-activity'],
    queryFn: async () => {
      const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
      const [events, deliveries, waiting, sent, failed] = await Promise.all([
        supabase.from('domain_events').select('id,event_type,status,attempts,last_error,created_at,next_attempt_at').neq('event_type', 'class.attended').order('created_at', { ascending: false }).limit(40),
        supabase.from('message_deliveries').select('id,channel,template_key,recipient,status,suppression_reason,error_message,created_at').order('created_at', { ascending: false }).limit(40),
        supabase.from('domain_events').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        supabase.from('message_deliveries').select('id', { count: 'exact', head: true }).eq('status', 'sent').gte('created_at', since),
        supabase.from('domain_events').select('id', { count: 'exact', head: true }).eq('status', 'failed'),
      ]);
      for (const result of [events, deliveries, waiting, sent, failed]) if (result.error) throw result.error;
      return { events: events.data ?? [], deliveries: deliveries.data ?? [], waiting: waiting.count ?? 0, sent: sent.count ?? 0, failed: failed.count ?? 0 };
    },
  });
  const run = useMutation({
    mutationFn: async (kind: 'sweep' | 'send') => kind === 'sweep'
      ? billingRequest<{ sweep: { messages_queued: number; sequence_steps: number }; delivery: { sent?: number } | null }>('enqueue-class-reminders', {}).then(result => `Sweep done: ${result.sweep.messages_queued + result.sweep.sequence_steps} queued, ${result.delivery?.sent ?? 0} sent`)
      : billingRequest<{ sent: number; deferred: number; failed: number }>('process-messaging-outbox', {}).then(result => `${result.sent} sent, ${result.deferred} waiting for daytime, ${result.failed} failed`),
    onSuccess: message => { toast.success(message); void queryClient.invalidateQueries({ queryKey: ['messaging-activity'] }); },
    onError: (error: Error) => toast.error(error.message),
  });

  if (activity.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading activity" /></div>;
  if (activity.isError || !activity.data) return <p role="alert" className="text-destructive">{(activity.error as Error)?.message}</p>;
  const { data } = activity;
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid grid-cols-3 gap-3">
          {[{ label: 'Waiting to send', value: data.waiting }, { label: 'Sent in 24 hours', value: data.sent }, { label: 'Failed', value: data.failed }].map(stat => (
            <div key={stat.label} className="rounded-lg border bg-card px-4 py-3"><p className="font-hero text-2xl">{stat.value}</p><p className="text-xs text-muted-foreground">{stat.label}</p></div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button loading={run.isPending && run.variables === 'sweep'} loadingText="Running…" variant="outline" disabled={run.isPending} onClick={() => run.mutate('sweep')}><RefreshCw className="h-4 w-4" />Run sweep now</Button>
          <Button loading={run.isPending && run.variables === 'send'} loadingText="Sending…" disabled={run.isPending} onClick={() => run.mutate('send')}><Send className="h-4 w-4" />Send queued now</Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">The sweep runs automatically every hour: it queues reminders and sequence steps, then sends. Booking confirmations go out the moment a member books.</p>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-lg">Delivery log</CardTitle></CardHeader>
          <CardContent>
            {data.deliveries.length === 0 ? <p className="text-sm text-muted-foreground">No messages have been sent yet.</p> : (
              <ul className="divide-y text-sm">
                {data.deliveries.map(row => (
                  <li key={row.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0"><p className="truncate font-medium">{row.template_key} <span className="font-normal text-muted-foreground">· {row.channel === 'sms' ? 'text' : 'email'}</span></p><p className="truncate text-muted-foreground">{row.recipient} · {when(row.created_at)}</p>{(row.error_message || row.suppression_reason) && <p className="text-xs text-muted-foreground">{row.error_message ?? REASON[row.suppression_reason!] ?? row.suppression_reason}</p>}</div>
                    <Badge variant={tone(row.status)}>{row.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg">Queue</CardTitle></CardHeader>
          <CardContent>
            {data.events.length === 0 ? <p className="text-sm text-muted-foreground">Nothing has been queued yet.</p> : (
              <ul className="divide-y text-sm">
                {data.events.map(row => (
                  <li key={row.id} className="flex items-start justify-between gap-3 py-2.5">
                    <div className="min-w-0"><p className="truncate font-medium">{row.event_type}</p><p className="text-muted-foreground">{when(row.created_at)}{row.status === 'pending' && new Date(row.next_attempt_at) > new Date() ? ` · sends ${when(row.next_attempt_at)}` : ''}</p>{row.last_error && <p className="text-xs text-muted-foreground">{REASON[row.last_error] ?? row.last_error}</p>}</div>
                    <Badge variant={tone(row.status)}>{row.status}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
