import { expect, test } from 'bun:test';
import postgres from 'postgres';
const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('saving an inquiry atomically queues exactly one accountless owner alert', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    await sql.begin(async tx => {
      const [row] = await tx`INSERT INTO public.leads(name,email,source) VALUES('Atomic verification','atomic-test@example.com','chatbot') RETURNING id`;
      const events = await tx`SELECT event_type,user_id,entity_id,idempotency_key FROM public.domain_events WHERE entity_id=${row.id}`;
      expect(events).toHaveLength(1);
      expect(events[0].user_id).toBeNull();
      expect(events[0].idempotency_key).toBe(`owner.inquiry:leads:${row.id}`);
      const [excluded] = await tx`INSERT INTO public.leads(name,email,source,status) VALUES('Excluded verification','excluded-test@example.com','chatbot','spam') RETURNING id`;
      const [excludedCount] = await tx`SELECT count(*)::int AS n FROM public.domain_events WHERE entity_id=${excluded.id}`;
      expect(excludedCount.n).toBe(0);
      const [count] = await tx`SELECT count(*)::int AS n FROM public.domain_events WHERE entity_id=${row.id}`;
      expect(count.n).toBe(1);
      throw new Error('ROLLBACK_TEST');
    });
  } catch (error) { if (!(error instanceof Error) || error.message !== 'ROLLBACK_TEST') throw error; }
  finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('chat capture also queues an owner alert without a membership', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    await sql.begin(async tx => {
      const [row] = await tx`INSERT INTO public.leads(name,email,source) VALUES('Chat verification','chat-test@example.com','chatbot') RETURNING id`;
      const [event] = await tx`SELECT event_type,entity_type,user_id FROM public.domain_events WHERE entity_id=${row.id}`;
      expect(event).toEqual({ event_type: 'owner.inquiry', entity_type: 'leads', user_id: null });
      throw new Error('ROLLBACK_TEST');
    });
  } catch (error) { if (!(error instanceof Error) || error.message !== 'ROLLBACK_TEST') throw error; }
  finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('visitors cannot queue alerts or read owner recipients; admins retain status-only contact updates', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [access] = await sql`SELECT has_function_privilege('anon','public.queue_owner_inquiry_internal()','EXECUTE') AS anon_queue,
      has_function_privilege('authenticated','public.queue_owner_inquiry_internal()','EXECUTE') AS member_queue,
      has_column_privilege('authenticated','public.contact_submissions','status','UPDATE') AS status_update,
      has_column_privilege('authenticated','public.contact_submissions','message','UPDATE') AS message_update`;
    expect(access).toEqual({ anon_queue: false, member_queue: false, status_update: true, message_update: false });
    const policies = await sql`SELECT qual FROM pg_policies WHERE schemaname='public' AND tablename='ops_settings' AND cmd='SELECT'`;
    expect(policies).toHaveLength(1);
    expect(policies[0].qual).toContain("'admin'");
  } finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('website storage uses an enabled atomic after-insert owner trigger', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const rows = await sql`SELECT t.tgtype::int AS type,t.tgenabled AS enabled,p.proname AS function
      FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid='public.contact_submissions'::regclass AND t.tgname='queue_contact_owner_alert'`;
    expect(rows).toEqual([{ type: 5, enabled: 'O', function: 'queue_owner_inquiry_internal' }]);
  } finally { await sql.end(); }
}, 30_000);