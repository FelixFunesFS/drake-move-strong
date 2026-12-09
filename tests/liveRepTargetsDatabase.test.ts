import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('live rep tuning stays staff-only and changes session targets without touching the clock', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [access] = await sql`select has_function_privilege('authenticated', 'public.display_tune_step(uuid,bigint,text,text,integer)', 'EXECUTE') as staff,
      has_function_privilege('anon', 'public.display_tune_step(uuid,bigint,text,text,integer)', 'EXECUTE') as visitor`;
    expect(access).toEqual({ staff: true, visitor: false });
    const [fn] = await sql`select prosrc from pg_proc where oid = 'public.display_tune_step(uuid,bigint,text,text,integer)'::regprocedure`;
    expect(fn.prosrc).toContain('public.can_control_display(_session_id)');
    expect(fn.prosrc).toContain("_field = 'reps' AND (_value < 1 OR _value > 999)");
    expect(fn.prosrc).toContain("NOT IN ('sets','emom')");
    expect(fn.prosrc).toContain("step -> 'repProgression'");
    expect(fn.prosrc).toContain("step -> 'parts'");
    expect(fn.prosrc).toContain("step -> 'roundMatrix'");
    expect(fn.prosrc).toContain("'doseOverride', null");
    expect(fn.prosrc).toContain("regexp_replace(target, '^[0-9]+', '')");
    const update = fn.prosrc.split('UPDATE public.display_sessions')[1]?.split('INSERT INTO')[0];
    expect(update).toBeDefined();
    expect(update).not.toContain('elapsed_ms');
    expect(update).not.toContain('anchor_at');
    expect(update).not.toContain('segment_index');
    expect(fn.prosrc).not.toContain('UPDATE public.workout_template_versions');
  } finally { await sql.end(); }
}, 30000);
