import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('executive reporting is owner-only and its comparisons use the preceding matching period', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [access] = await sql`select
      has_function_privilege('anon','public.admin_report(text,text,timestamptz,timestamptz)','EXECUTE') as anon_report,
      has_function_privilege('authenticated','public.admin_report(text,text,timestamptz,timestamptz)','EXECUTE') as member_report,
      has_function_privilege('authenticated','public.report_executive_internal(text,timestamptz,timestamptz)','EXECUTE') as member_internal,
      has_function_privilege('service_role','public.report_executive_internal(text,timestamptz,timestamptz)','EXECUTE') as service_internal`;
    expect(access).toEqual({ anon_report: false, member_report: true, member_internal: false, service_internal: true });

    const functions = await sql`select proname, prosrc from pg_proc where pronamespace='public'::regnamespace and proname in ('admin_report','report_executive_internal','report_revenue_internal','report_attendance_internal')`;
    const source = Object.fromEntries(functions.map(fn => [fn.proname, fn.prosrc]));
    expect(source.admin_report).toContain("WHEN 'executive'");
    expect(source.report_executive_internal).toContain('_from - (_to - _from)');
    expect(source.report_executive_internal).toContain('intro_rate - previous_intro_rate');
    expect(source.report_executive_internal).toContain('fill_rate - previous_fill_rate');
    expect(source.report_revenue_internal).toContain("FILTER (WHERE membership_id IS NOT NULL)");
    expect(source.report_revenue_internal).toContain("FILTER (WHERE membership_id IS NULL)");
    expect(source.report_attendance_internal).toContain("'session_details'");
  } finally { await sql.end(); }
}, 30_000);
