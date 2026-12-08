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
