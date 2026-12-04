import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('workouts, versions and studio display sessions are closed to everyone but the right staff', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const tables = ['exercises', 'workout_templates', 'workout_template_versions', 'display_sessions', 'display_commands'];

    // Signed-out visitors reach none of it; signed-in staff can only read versions, sessions and the control log.
    const allowed: Record<string, string> = {};
    for (const table of tables) {
      const [row] = await sql`
        select has_table_privilege('anon', ${`public.${table}`}, 'SELECT, INSERT, UPDATE, DELETE') as anon,
               concat_ws(',',
                 case when has_table_privilege('authenticated', ${`public.${table}`}, 'SELECT') then 'SELECT' end,
                 case when has_table_privilege('authenticated', ${`public.${table}`}, 'INSERT') then 'INSERT' end,
                 case when has_table_privilege('authenticated', ${`public.${table}`}, 'UPDATE') then 'UPDATE' end,
                 case when has_table_privilege('authenticated', ${`public.${table}`}, 'DELETE') then 'DELETE' end) as member`;
      expect(`${table}: anon ${row.anon}`).toBe(`${table}: anon false`);
      allowed[table] = row.member;
    }
    expect(allowed).toEqual({
      exercises: 'SELECT,INSERT,UPDATE,DELETE',
      // Draft fields are writable column by column; the whole row is not.
      workout_templates: 'SELECT,DELETE',
      workout_template_versions: 'SELECT',
      display_sessions: 'SELECT',
      display_commands: 'SELECT',
    });

    // Publication state and ownership change only through the guarded functions.
    const [columns] = await sql`
      select has_column_privilege('authenticated', 'public.workout_templates', 'content', 'UPDATE') as content,
             has_column_privilege('authenticated', 'public.workout_templates', 'status', 'UPDATE') as status,
             has_column_privilege('authenticated', 'public.workout_templates', 'current_version_id', 'UPDATE') as version,
             has_column_privilege('authenticated', 'public.workout_templates', 'coach_id', 'UPDATE') as owner,
             has_column_privilege('authenticated', 'public.workout_templates', 'status', 'INSERT') as insert_status`;
    expect(columns).toEqual({ content: true, status: false, version: false, owner: false, insert_status: false });

    const security = await sql`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relname in ${sql(tables)}`;
    expect(security.every(row => row.relrowsecurity)).toBe(true);
    const policies = await sql`select tablename, policyname, cmd, roles::text[] as roles from pg_policies where schemaname = 'public' and tablename in ${sql(tables)}`;
    expect(policies.every(row => row.roles.length === 1 && row.roles[0] === 'authenticated')).toBe(true);
    expect(policies.filter(row => row.tablename === 'workout_template_versions').map(row => row.cmd)).toEqual(['SELECT', 'SELECT']);
    expect(policies.filter(row => ['display_sessions', 'display_commands'].includes(row.tablename)).every(row => row.cmd === 'SELECT')).toBe(true);

    // A published version can never be rewritten.
    const guards = await sql`
      select t.tgname, t.tgtype from pg_trigger t
       where t.tgrelid = 'public.workout_template_versions'::regclass and not t.tgisinternal`;
    expect(guards.map(row => row.tgname)).toEqual(['forbid_workout_version_change']);
    // Bit 1 = row level, bit 2 = before, bit 8 = delete, bit 16 = update.
    expect(guards[0].tgtype & 27).toBe(27);

    const functions = await sql`
      select p.proname, p.prosecdef,
             has_function_privilege('anon', p.oid, 'EXECUTE') as anon,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') as member
        from pg_proc p
       where p.pronamespace = 'public'::regnamespace
         and p.proname in ('publish_workout_template', 'duplicate_workout_template', 'set_workout_template_archived', 'start_display_session',
                           'get_display_session', 'display_command', 'display_override_step', 'display_heartbeat', 'can_control_display', 'can_listen_display',
                           'display_session_payload', 'assert_workout_content', 'ring_display_session', 'end_display_for_cancelled_class', 'pin_workout_plan_version')`;
    expect(functions).toHaveLength(15);
    expect(functions.filter(row => row.anon)).toEqual([]);
    const internal = ['display_session_payload', 'assert_workout_content', 'ring_display_session', 'end_display_for_cancelled_class', 'pin_workout_plan_version'];
    for (const row of functions) expect(`${row.proname}:${row.member}`).toBe(`${row.proname}:${!internal.includes(row.proname)}`);

    // Every command carries the caller's sequence number and stale ones are ignored.
    const [command] = await sql`select prosrc from pg_proc where proname = 'display_command' and pronamespace = 'public'::regnamespace`;
    expect(command.prosrc).toContain('can_control_display(_session_id)');
    expect(command.prosrc).toContain("d.seq <> _seq OR d.status = 'ended'");
    expect(command.prosrc).toContain("'stale', true");

    // Live updates: a private topic only the session's staff may join.
    const listen = await sql`select qual, roles::text[] as roles from pg_policies where schemaname = 'realtime' and tablename = 'messages' and policyname = 'Staff listen to the display sessions they control'`;
    expect(listen).toHaveLength(1);
    expect(listen[0].roles).toEqual(['authenticated']);
    expect(listen[0].qual).toContain('can_listen_display');

    // The library holds the foundation movements in every family.
    const families = await sql`select family, count(*)::int as movements from public.exercises where is_active group by family`;
    expect(families.reduce((sum, row) => sum + row.movements, 0)).toBeGreaterThanOrEqual(30);
    expect(families.map(row => row.family).sort()).toEqual(['ballistics', 'breathing', 'carries', 'crawling', 'grinds', 'rolling_rocking']);
  } finally {
    await sql.end();
  }
});
