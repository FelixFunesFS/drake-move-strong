import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('a waiver signature is checked by the database and signed documents stay private', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const triggers = await sql`
      select t.tgname, t.tgtype, p.prosrc, has_function_privilege('authenticated', p.oid, 'EXECUTE') as member
        from pg_trigger t join pg_proc p on p.oid = t.tgfoid
       where t.tgrelid = 'public.member_contracts'::regclass and not t.tgisinternal`;
    expect(triggers.map(row => row.tgname)).toEqual(['enforce_contract_signature']);
    const [guard] = triggers;
    // Bit 1 = row level, bit 2 = before, bit 4 = insert.
    expect(guard.tgtype & 7).toBe(7);
    expect(guard.member).toBe(false);
    expect(guard.prosrc).toContain('NEW.template_version IS DISTINCT FROM t.version');
    expect(guard.prosrc).toContain('NEW.signed_at := now()');
    expect(guard.prosrc).toContain("'^data:image/png;base64,");

    const policies = await sql`select policyname, cmd, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'member_contracts' order by policyname`;
    expect(policies.map(row => `${row.cmd}: ${row.policyname}`)).toEqual(['SELECT: Admins can view all contracts', 'INSERT: Users can sign contracts', 'SELECT: Users can view own contracts']);
    expect(policies.find(row => row.cmd === 'INSERT')!.with_check).toContain('auth.uid() = user_id');
  } finally {
    await sql.end();
  }
});
