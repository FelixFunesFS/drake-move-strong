import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import AdminLayout from '@/components/admin/AdminLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Bell, RefreshCw, Send } from 'lucide-react';
import { format } from 'date-fns';

export default function MessagingMonitor() {
  const queryClient = useQueryClient();
  const [runningReminders, setRunningReminders] = useState(false);
  const [runningOutbox, setRunningOutbox] = useState(false);

  const { data: events, isLoading: loadingEvents } = useQuery({
    queryKey: ['admin-domain-events'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('domain_events')
        .select('id, event_type, status, attempts, last_error, created_at, processed_at')
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: deliveries, isLoading: loadingDeliveries } = useQuery({
    queryKey: ['admin-message-deliveries'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('message_deliveries')
        .select('id, channel, template_key, recipient, status, suppression_reason, error_message, created_at')
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      return data ?? [];
    },
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-domain-events'] });
    queryClient.invalidateQueries({ queryKey: ['admin-message-deliveries'] });
  };

  async function handleEnqueueReminders() {
    setRunningReminders(true);
    try {
      const { data, error } = await supabase.functions.invoke('enqueue-class-reminders');
      if (error) throw error;
      toast.success(`Enqueued ${data?.enqueued24h ?? 0} (24h) and ${data?.enqueued2h ?? 0} (2h) reminders.`);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to enqueue reminders');
    } finally {
      setRunningReminders(false);
    }
  }

  async function handleProcessOutbox() {
    setRunningOutbox(true);
    try {
      const { data, error } = await supabase.functions.invoke('process-messaging-outbox');
      if (error) throw error;
      toast.success(`Processed ${data?.processed ?? 0}, suppressed ${data?.suppressed ?? 0}, failed ${data?.failed ?? 0}.`);
      refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to process outbox');
    } finally {
      setRunningOutbox(false);
    }
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="font-hero text-3xl uppercase">Messaging Outbox</h1>
            <p className="text-muted-foreground">Monitor automated class reminders, booking notices, and delivery logs.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleEnqueueReminders} disabled={runningReminders}>
              <Bell className="h-4 w-4 mr-2" />
              {runningReminders ? 'Scanning…' : 'Enqueue Class Reminders'}
            </Button>
            <Button onClick={handleProcessOutbox} disabled={runningOutbox}>
              <Send className="h-4 w-4 mr-2" />
              {runningOutbox ? 'Processing…' : 'Process Outbox Now'}
            </Button>
            <Button variant="ghost" size="icon" onClick={refreshAll} aria-label="Refresh">
              <RefreshCw className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Recent Domain Events</CardTitle>
              <CardDescription>Queued booking, reminder, and billing triggers</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingEvents ? (
                <p className="text-sm text-muted-foreground">Loading events…</p>
              ) : !events?.length ? (
                <p className="text-sm text-muted-foreground">No events queued yet.</p>
              ) : (
                events.map((evt) => (
                  <div key={evt.id} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0 text-sm">
                    <div>
                      <p className="font-medium">{evt.event_type}</p>
                      <p className="text-xs text-muted-foreground">
                        {format(new Date(evt.created_at), 'MMM d, h:mm a')} · attempts: {evt.attempts}
                      </p>
                      {evt.last_error && <p className="text-xs text-destructive">{evt.last_error}</p>}
                    </div>
                    <Badge variant={evt.status === 'processed' ? 'default' : evt.status === 'failed' ? 'destructive' : 'secondary'}>
                      {evt.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Delivery Log</CardTitle>
              <CardDescription>Sent, suppressed (quiet hours / opt-out), and failed deliveries</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {loadingDeliveries ? (
                <p className="text-sm text-muted-foreground">Loading deliveries…</p>
              ) : !deliveries?.length ? (
                <p className="text-sm text-muted-foreground">No deliveries recorded yet.</p>
              ) : (
                deliveries.map((del) => (
                  <div key={del.id} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{del.template_key} ({del.channel})</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {del.recipient || 'No recipient'} · {format(new Date(del.created_at), 'MMM d, h:mm a')}
                      </p>
                      {(del.suppression_reason || del.error_message) && (
                        <p className="text-xs text-muted-foreground">{del.suppression_reason || del.error_message}</p>
                      )}
                    </div>
                    <Badge variant={del.status === 'sent' ? 'default' : del.status === 'failed' ? 'destructive' : 'secondary'}>
                      {del.status}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}