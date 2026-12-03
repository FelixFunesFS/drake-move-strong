import { expect, test } from 'bun:test';
import postgres from 'postgres';
const url = process.env.SUPABASE_DB_URL;
test.skipIf(!url)('PunchPass imports preserve source dates, times, instructors and online class identity', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [result] = await sql`select count(*)::int as total, count(*) filter (where s.start_time = (p.class_date+p.start_time) at time zone 'America/New_York' and s.instructor_name is not distinct from p.instructor and c.is_online is not distinct from p.is_online and t.name=p.class_name)::int as matched from class_schedules s join punchpass_schedule p on p.punchpass_url=s.punchpass_source_key join classes c on c.id=s.class_id join class_types t on t.id=c.class_type_id where s.start_time>=now()`;
    expect(result.total).toBeGreaterThan(0);
    expect(result.matched).toBe(result.total);
    const [dupes] = await sql`select count(*)::int as total from (select punchpass_source_key from class_schedules where punchpass_source_key is not null group by 1 having count(*)>1) d`;
    expect(dupes.total).toBe(0);
  } finally { await sql.end(); }
});
test.skipIf(!url)('Unknown PunchPass capacity stays closed rather than using fabricated limits', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [result] = await sql`select count(*)::int as total from class_schedules where punchpass_source_key is not null and capacity=0 and status='scheduled'`;
    expect(result.total).toBe(0);
    const [priv] = await sql`select has_function_privilege('anon','public.refresh_native_punchpass_schedule(boolean)','EXECUTE') as anon_can, pg_get_functiondef('public.refresh_native_punchpass_schedule(boolean)'::regprocedure) as definition`;
    expect(priv.anon_can).toBe(false);
    expect(priv.definition).toContain("auth.role() IS DISTINCT FROM 'service_role'");
    expect(priv.definition).not.toContain("current_user <> 'postgres'");
  } finally { await sql.end(); }
});
for (const [online, capacity, label] of [[false,12,'studio'],[true,10,'Zoom']] as const) {
  test.skipIf(!url)(`${label} sessions use the owner-confirmed maximum of ${capacity}`, async () => {
    if (!url) return;
    const sql = postgres(url, { max: 1, prepare: false });
    try {
      const settings = await sql`select studio_class_capacity,online_class_capacity from app_settings where id=1`;
      expect(online ? settings[0].online_class_capacity : settings[0].studio_class_capacity).toBe(capacity);
      const rows = await sql`select s.capacity,s.status from class_schedules s join classes c on c.id=s.class_id where s.punchpass_source_key is not null and c.is_online=${online} and s.start_time>=now()`;
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) { expect(row.capacity).toBe(capacity); expect(row.status).toBe('scheduled'); }
      const [fn] = await sql`select pg_get_functiondef('public.refresh_native_punchpass_schedule(boolean)'::regprocedure) as definition`;
      expect(fn.definition).toContain('v_cap:=least(v_cap,r.spots_total)');
    } finally { await sql.end(); }
  });
}
