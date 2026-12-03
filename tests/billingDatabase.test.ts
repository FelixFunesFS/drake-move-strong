import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;
test.skipIf(!url)('billing tables and event processing deny direct member writes', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [permissions] = await sql`select has_function_privilege('authenticated','public.process_billing_event(text,text,text,bigint,uuid,jsonb,jsonb,text,jsonb,jsonb)','EXECUTE') as can_process, has_table_privilege('authenticated','public.credit_ledger','INSERT') as can_insert, has_table_privilege('authenticated','public.invoices','UPDATE') as can_update_invoice`;
    expect(permissions.can_process).toBe(false);
    expect(permissions.can_insert).toBe(false);
    expect(permissions.can_update_invoice).toBe(false);
    const tables = await sql`select relname,relrowsecurity from pg_class where relnamespace='public'::regnamespace and relname in ('credit_ledger','invoices','payments','stripe_events','billing_checkouts')`;
    expect(tables.length).toBe(5);
    expect(tables.every(table => table.relrowsecurity)).toBe(true);
  } finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('process_billing_event is service-role only and stripe_events enforces unique event ids', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [priv] = await sql`select has_function_privilege('service_role','public.process_billing_event(text,text,text,bigint,uuid,jsonb,jsonb,text,jsonb,jsonb)','EXECUTE') as service_can, has_function_privilege('anon','public.process_billing_event(text,text,text,bigint,uuid,jsonb,jsonb,text,jsonb,jsonb)','EXECUTE') as anon_can`;
    expect(priv.service_can).toBe(true);
    expect(priv.anon_can).toBe(false);
    const [pk] = await sql`select count(*)::int as cnt from pg_constraint where conrelid = 'public.stripe_events'::regclass and contype = 'p'`;
    expect(pk.cnt).toBe(1);
    const [bookingPriv] = await sql`select
      has_function_privilege('authenticated','public.book_class_atomic(uuid,text)','EXECUTE') as auth_book,
      has_function_privilege('anon','public.book_class_atomic(uuid,text)','EXECUTE') as anon_book,
      has_function_privilege('authenticated','public.cancel_booking_atomic(uuid,text,text)','EXECUTE') as auth_cancel,
      has_function_privilege('authenticated','public.checkin_booking_atomic(uuid,boolean)','EXECUTE') as auth_checkin`;
    expect(bookingPriv.auth_book).toBe(true);
    expect(bookingPriv.anon_book).toBe(false);
    expect(bookingPriv.auth_cancel).toBe(true);
    expect(bookingPriv.auth_checkin).toBe(true);
  } finally {
    await sql.end();
  }
}, 30_000);
