import { supabase } from '@/integrations/supabase/client';

/**
 * Sends the signed-in person's queued messages now (members: only their own confirmations; staff: the whole queue)
 * instead of waiting for the hourly run. `keepalive` lets the request finish even if they leave the page right away.
 */
export function flushQueuedMessages() {
  void supabase.auth.getSession().then(({ data }) => {
    const token = data.session?.access_token;
    if (!token) return;
    return fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/process-messaging-outbox`, {
      method: 'POST', keepalive: true, body: '{}',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
    });
  }).catch(() => undefined);
}
