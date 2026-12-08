import { expect, test } from 'bun:test';
import postgres from 'postgres';
const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('health intakes are private, read-only in the browser and scoped to assigned coaches', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [access] = await sql`select has_table_privilege('anon','public.client_intakes','SELECT') as visitor,
      has_table_privilege('authenticated','public.client_intakes','INSERT,UPDATE,DELETE') as writable,
      (select relrowsecurity from pg_class where oid='public.client_intakes'::regclass) as rls,
      has_function_privilege('authenticated','public.save_client_intake_internal(uuid,text,text,text,jsonb,text,uuid)','EXECUTE') as direct_save`;
    expect(access).toEqual({ visitor: false, writable: false, rls: true, direct_save: false });
    const [policy] = await sql`select qual from pg_policies where tablename='client_intakes'`;
    expect(policy.qual).toContain('coach_id = auth.uid()');
    expect(policy.qual).toContain("status = 'active'");
    expect(policy.qual).toContain('user_id = auth.uid()');
    const [bucket] = await sql`select public from storage.buckets where id='client-intakes'`;
    expect(bucket.public).toBe(false);
  } finally { await sql.end(); }
});
test.skipIf(!url)('account exports include intakes and account anonymization removes health records', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [privacy] = await sql`select
      (select prosrc like '%''training_intakes''%' from pg_proc where proname='export_member_data') as exported,
      (select prosrc like '%DELETE FROM public.client_intakes WHERE user_id = OLD.id%' from pg_proc where proname='remove_intakes_on_anonymization') as removed`;
    expect(privacy).toEqual({ exported: true, removed: true });
  } finally { await sql.end(); }
});

test.skipIf(!url)('private intake PDF reads explicitly require the linked member or authorized staff', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  const connection = await sql.reserve();
  try {
    await connection`begin`;
    const [member] = await connection`select id from public.profiles p where not exists (
      select 1 from public.user_roles r where r.user_id=p.id and r.role in ('admin','coach')
    ) limit 1`;
    if (!member) throw new Error('A non-staff member is required for intake access verification');
    const [policy] = await connection`select qual, roles::text as roles from pg_policies
      where schemaname='storage' and tablename='objects' and policyname='Read authorized intake PDF'`;
    expect(policy.roles).toBe('{authenticated}');
    expect(policy.qual).toContain('i.user_id = auth.uid()');
    expect(policy.qual).toContain("has_role(auth.uid(), 'admin'");
    expect(policy.qual).toContain("has_role(auth.uid(), 'coach'");
    expect(policy.qual).toContain('p.user_id = i.user_id');
    expect(policy.qual).toContain('p.coach_id = auth.uid()');
    expect(policy.qual).toContain("p.status = 'active'");

    // The test connection cannot execute managed auth helpers. Evaluate the saved
    // predicate with equivalent caller/role lookups, without granting extra access.
    const callerId = "nullif(current_setting('request.jwt.claim.sub', true), '')::uuid";
    const predicate = policy.qual
      .replaceAll("has_role(auth.uid(), 'admin'::app_role)", `(exists (select 1 from public.user_roles r where r.user_id = ${callerId} and r.role = 'admin'))`)
      .replaceAll("has_role(auth.uid(), 'coach'::app_role)", `(exists (select 1 from public.user_roles r where r.user_id = ${callerId} and r.role = 'coach'))`)
      .replaceAll('auth.uid()', callerId);

    const id = crypto.randomUUID();
    const path = `${id}/signed.pdf`;
    await connection`insert into public.client_intakes
      (id,user_id,name,email,answers,pdf_path,content_hash)
      values (${id},${member.id},'Permission check','permission-check@example.invalid','{}',${path},'permission-check')`;
    const allowed = async (caller: string, bucket = 'client-intakes', file = path) => {
      await connection`select set_config('request.jwt.claim.sub',${caller},true),
        set_config('request.jwt.claims',${JSON.stringify({ sub: caller, role: 'authenticated' })},true)`;
      const [result] = await connection`select ${connection.unsafe(predicate)} as allowed
        from (values (${bucket}::text,${file}::text)) as objects(bucket_id,name)`;
      return result.allowed;
    };
    expect(await allowed(member.id)).toBe(true);
    expect(await allowed(crypto.randomUUID())).toBe(false);
    expect(await allowed('')).toBe(false);
    expect(await allowed(member.id, 'og-images')).toBe(false);
    expect(await allowed(member.id, 'client-intakes', `${crypto.randomUUID()}/signed.pdf`)).toBe(false);
    const [admin] = await connection`select user_id from public.user_roles where role='admin' limit 1`;
    if (!admin) throw new Error('An owner account is required for staff access verification');
    expect(await allowed(admin.user_id)).toBe(true);
  } finally {
    await connection`rollback`;
    connection.release();
    await sql.end();
  }
});
