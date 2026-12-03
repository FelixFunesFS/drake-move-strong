import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('only the secure service can complete, start-for-a-member or decline an account deletion', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const functions = await sql`
      select p.proname, has_function_privilege('authenticated', p.oid, 'EXECUTE') as member, has_function_privilege('anon', p.oid, 'EXECUTE') as visitor, p.prosrc
        from pg_proc p where p.pronamespace = 'public'::regnamespace
         and p.proname in ('anonymize_member_internal', 'request_account_deletion_internal', 'decline_account_deletion_internal', 'export_member_data', 'cancel_account_deletion')`;
    expect(functions.length).toBe(5);
    for (const fn of functions) {
      expect(fn.visitor).toBe(false);
      if (fn.proname.endsWith('_internal')) {
        expect(fn.member).toBe(false);
        expect(fn.prosrc).toContain("auth.role() IS DISTINCT FROM 'service_role'");
      }
    }
    const exporter = functions.find(fn => fn.proname === 'export_member_data')!;
    expect(exporter.member).toBe(true);
    expect(exporter.prosrc).toContain("v_target <> v_actor AND NOT public.has_role(v_actor, 'admin')");
  } finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('deletion requests and PunchPass imports cannot be written from the browser, and visitors cannot read them', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const writes = await sql`select tablename, cmd from pg_policies where schemaname = 'public' and tablename in ('account_requests', 'member_imports') and cmd <> 'SELECT'`;
    expect(writes.length).toBe(0);
    const [grants] = await sql`select
      has_table_privilege('anon', 'public.account_requests', 'SELECT') as visitor_requests, has_table_privilege('anon', 'public.member_imports', 'SELECT') as visitor_imports,
      has_table_privilege('authenticated', 'public.account_requests', 'INSERT') as member_insert_request, has_table_privilege('authenticated', 'public.member_imports', 'UPDATE') as member_update_import`;
    expect(grants.visitor_requests).toBe(false);
    expect(grants.visitor_imports).toBe(false);
    expect(grants.member_insert_request).toBe(false);
    expect(grants.member_update_import).toBe(false);
  } finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('deleting an account keeps payment history and the signed waiver', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [fn] = await sql`select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'anonymize_member_internal'`;
    for (const kept of ['invoices', 'payments', 'credit_ledger', 'member_contracts WHERE', 'profiles WHERE']) expect(fn.prosrc).not.toContain(`DELETE FROM public.${kept}`);
    expect(fn.prosrc).not.toContain('auth.users');
    expect(fn.prosrc).toContain('promote_waitlist_internal');
  } finally { await sql.end(); }
}, 30_000);
