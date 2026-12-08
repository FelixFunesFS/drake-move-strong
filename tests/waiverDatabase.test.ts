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
    expect(guard.prosrc).toContain('NEW.signed_content := t.content');
    expect(guard.prosrc).toContain("NEW.signer_capacity NOT IN ('adult', 'guardian')");
    expect(guard.prosrc).toContain("NEW.signer_capacity = 'guardian' AND NEW.minor_name IS NULL");

    const policies = await sql`select policyname, cmd, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'member_contracts' order by policyname`;
    expect(policies.map(row => `${row.cmd}: ${row.policyname}`)).toEqual(['SELECT: Admins can view all contracts', 'INSERT: Users can sign contracts', 'SELECT: Users can view own contracts']);
    expect(policies.find(row => row.cmd === 'INSERT')!.with_check).toContain('auth.uid() = user_id');

    const [history] = await sql`select count(*) filter (where signed_content is null) as missing,
      (select version from public.contract_templates where slug = 'liability-waiver') as waiver_version,
      (select count(*) from public.studio_policies where version >= 2 and body like '%95 Tall Oak Ave, Suite 102%' and body like '%third business day%') as current_policy
      from public.member_contracts`;
    expect(Number(history.missing)).toBe(0);
    expect(Number(history.waiver_version)).toBeGreaterThan(1);
    expect(Number(history.current_policy)).toBe(1);

    // Exercise the real trigger, then roll back so no test signature or member record remains.
    await sql`begin`;
    try {
      const [template] = await sql`select id, version, content from public.contract_templates where slug = 'liability-waiver'`;
      const [member] = await sql`select p.id from public.profiles p
        where not exists (select 1 from public.member_contracts mc where mc.user_id = p.id and mc.template_id = ${template.id} and mc.template_version = ${template.version}) limit 1`;
      if (!member) throw new Error('A member without the current waiver is required for the signature transaction test');
      const signature = `data:image/png;base64,${'A'.repeat(600)}`;
      const [signed] = await sql`insert into public.member_contracts
        (user_id, template_id, template_version, signature_data, signer_capacity, minor_name, signed_content)
        values (${member.id}, ${template.id}, ${template.version}, ${signature}, 'adult', null, 'browser text must not win')
        returning signed_content, signed_at, signer_capacity, minor_name`;
      expect(signed.signed_content).toBe(template.content);
      expect(signed.signer_capacity).toBe('adult');
      expect(signed.minor_name).toBeNull();
      expect(signed.signed_at).not.toBeNull();
      await sql`rollback`;
    } catch (error) {
      await sql`rollback`;
      throw error;
    }
  } finally {
    await sql.end();
  }
});
