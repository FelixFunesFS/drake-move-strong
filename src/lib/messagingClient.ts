import { supabase } from '@/integrations/supabase/client';

/** Sends the signed-in person's queued messages now (members: their own confirmations; staff: the whole queue) instead of waiting for the hourly run. */
export function flushQueuedMessages() {
  void supabase.functions.invoke('process-messaging-outbox', { body: {} }).catch(() => undefined);
}
