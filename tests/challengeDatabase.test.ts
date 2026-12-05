import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('challenge tables and routines are closed to visitors and to direct member writes', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const allowed: Record<string, string> = {};
    for (const table of ['challenges', 'challenge_enrollments', 'challenge_logs']) {
      const [row] = await sql`
        select has_table_privilege('anon', ${`public.${table}`}, 'SELECT, INSERT, UPDATE, DELETE') as anon,
               (select relrowsecurity from pg_class where oid = ${`public.${table}`}::regclass) as rls,
               concat_ws(',',
                 case when has_table_privilege('authenticated', ${`public.${table}`}, 'SELECT') then 'SELECT' end,
                 case when has_table_privilege('authenticated', ${`public.${table}`}, 'INSERT') then 'INSERT' end,
                 case when has_table_privilege('authenticated', ${`public.${table}`}, 'UPDATE') then 'UPDATE' end,
                 case when has_table_privilege('authenticated', ${`public.${table}`}, 'DELETE') then 'DELETE' end) as member`;
      expect(`${table}: anon ${row.anon}, rls ${row.rls}`).toBe(`${table}: anon false, rls true`);
      allowed[table] = row.member;
    }
    // Owners edit challenges through the admin-only policy; sign-ups, totals and entries change only inside the routines.
    expect(allowed).toEqual({ challenges: 'SELECT,INSERT,UPDATE,DELETE', challenge_enrollments: 'SELECT', challenge_logs: 'SELECT' });

    const routines = await sql`
      select p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') as anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') as member
        from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like any (array['%challenge%'])`;
    const open = (role: 'anon' | 'member') => routines.filter(row => row[role]).map(row => row.proname).sort();
    expect(open('anon')).toEqual([]);
    expect(open('member')).toEqual([
      'admin_challenge_participants', 'admin_challenges', 'challenge_detail', 'challenge_overview',
      'join_challenge', 'leave_challenge', 'log_challenge_progress', 'remove_challenge_log', 'set_challenge_board',
    ]);

    // Account deletion removes challenge entries, and "Download my data" includes them.
    const [privacy] = await sql`
      select (select prosrc like '%DELETE FROM public.challenge_enrollments WHERE user_id = _user_id%' from pg_proc where proname = 'anonymize_member_internal') as removed,
             (select prosrc like '%''challenges'', COALESCE(%' from pg_proc where proname = 'export_member_data') as exported`;
    expect(privacy).toEqual({ removed: true, exported: true });
  } finally {
    await sql.end();
  }
});

test.skipIf(!url)('the challenge routines keep the rules members and owners were promised', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const rows = await sql`select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname like '%challenge%'`;
    const source = Object.fromEntries(rows.map(row => [row.proname, row.prosrc as string]));

    // A free perk for members: an active, on-hold or payment-due membership, or a staff role.
    expect(source.challenge_member_internal).toContain("m.status IN ('active', 'past_due', 'paused')");
    expect(source.challenge_member_internal).toContain("r.role IN ('admin', 'coach', 'front_desk')");
    for (const routine of ['join_challenge', 'log_challenge_progress']) {
      expect(source[routine]).toContain('IF NOT public.challenge_member_internal(v_user) THEN');
      expect(source[routine]).toContain("status = 'published'");
    }
    expect(source.join_challenge).toContain('IF v_today > v_c.ends_on THEN');
    expect(source.join_challenge).toContain('ON CONFLICT (challenge_id, user_id) DO NOTHING');

    // Entries: above zero, a challenge day up to today, inside the daily limit, open 3 days after the end (LOG_GRACE_DAYS).
    const log = source.log_challenge_progress;
    expect(log).toContain('IF v_today > v_c.ends_on + 3 THEN');
    expect(log).toContain('IF v_day < v_c.starts_on OR v_day > LEAST(v_today, v_c.ends_on) THEN');
    expect(log).toContain('IF v_amount IS NULL OR v_amount <= 0 THEN');
    expect(log).toContain('IF v_day_total + v_amount > v_c.max_per_day THEN');
    expect(log).toContain('FOR UPDATE');
    // The total and the finish are worked out from the entries, never taken from the phone.
    expect(log).toContain('SELECT COALESCE(sum(amount), 0) INTO v_total FROM public.challenge_logs WHERE enrollment_id = v_me.id');
    expect(log).toContain('completed_at = CASE WHEN v_total >= v_c.target THEN COALESCE(completed_at, now()) ELSE NULL END');

    // Members remove only their own entries while the challenge is open; an owner's removal is audited.
    const remove = source.remove_challenge_log;
    expect(remove).toContain('IF NOT FOUND OR (v_log.user_id <> v_user AND NOT v_admin) THEN');
    expect(remove).toContain('IF NOT v_admin AND v_today > v_c.ends_on + 3 THEN');
    expect(remove).toContain("'challenge.entry_removed'");

    // The board names only members who chose to be shown, and only to members and staff.
    expect(source.challenge_detail).toContain("'board', CASE WHEN v_c.show_board AND v_eligible THEN");
    expect(source.challenge_detail).toContain('WHERE (b.on_board AND b.place <= 50) OR b.me');
    expect(source.challenge_overview).toContain('c.ends_on + 3 >= v_today');
    for (const routine of ['admin_challenges', 'admin_challenge_participants']) {
      expect(source[routine]).toContain("IF NOT COALESCE(public.has_role(auth.uid(), 'admin'), false) THEN RAISE EXCEPTION 'Admin access required'");
    }

    // A joined challenge is archived, not deleted, and its dates cannot be moved past entries already logged.
    expect(source.challenges_guard).toContain('Archive it instead of deleting it');
    expect(source.challenges_guard).toContain('l.logged_for < NEW.starts_on OR l.logged_for > NEW.ends_on');
    expect(source.challenges_retarget).toContain('CASE WHEN total >= NEW.target THEN COALESCE(completed_at, now()) ELSE NULL END');
  } finally {
    await sql.end();
  }
});
