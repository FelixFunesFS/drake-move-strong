/** Sends anything just queued for members (receipts, notices) without waiting for the hourly run, which is only the fallback. */
export function deliverQueuedMessages() {
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return;
  const work = fetch(`${url}/functions/v1/process-messaging-outbox`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: '{}' })
    .then(response => response.body?.cancel()).catch(() => undefined);
  // deno-lint-ignore no-explicit-any
  (globalThis as any).EdgeRuntime?.waitUntil?.(work);
}
