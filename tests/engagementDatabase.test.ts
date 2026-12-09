import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('a member can only read their own attendance, and roster details stay with the class coach', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [access] = await sql`
      select has_function_privilege('authenticated', 'public.member_attendance_summary()', 'EXECUTE') as member_summary,
             has_function_privilege('anon', 'public.member_attendance_summary()', 'EXECUTE') as visitor_summary,
             has_function_privilege('authenticated', 'public.roster_intel_internal(uuid[])', 'EXECUTE') as member_intel,
             has_function_privilege('anon', 'public.roster_intel_internal(uuid[])', 'EXECUTE') as visitor_intel,
             has_function_privilege('authenticated', 'public.staff_roster_flags(uuid[])', 'EXECUTE') as staff_flags,
             has_function_privilege('anon', 'public.staff_roster_flags(uuid[])', 'EXECUTE') as visitor_flags`;
    expect(access).toEqual({ member_summary: true, visitor_summary: false, member_intel: false, visitor_intel: false, staff_flags: true, visitor_flags: false });

    const functions = await sql`select proname, pronargs, prosrc from pg_proc where pronamespace = 'public'::regnamespace
      and proname in ('member_attendance_summary', 'staff_roster_flags', 'staff_class_roster')`;
    const source = Object.fromEntries(functions.map(row => [row.proname, row]));
    // No parameter to ask for someone else: the summary is always the caller's.
    expect(source.member_attendance_summary.pronargs).toBe(0);
    expect(source.member_attendance_summary.prosrc).toContain('b.user_id = v_user');
    // Counts are only returned for classes the caller may run.
    expect(source.staff_roster_flags.prosrc).toContain('public.can_run_class(ids.id)');
    // The roster keeps its coach-or-owner rule and the fields the published app already reads.
    expect(source.staff_class_roster.prosrc).toContain('This class is assigned to another coach');
    for (const field of ['first_class', 'has_health_notes', 'attended_before', 'health_note']) expect(source.staff_class_roster.prosrc).toContain(`'${field}'`);
  } finally { await sql.end(); }
}, 30_000);
