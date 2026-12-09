import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('archived content is hidden from public and member reads but restorable by staff', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const columns = await sql`
      SELECT table_name FROM information_schema.columns
      WHERE table_schema = 'public' AND column_name = 'archived_at'
        AND table_name IN ('videos', 'video_categories', 'exercises', 'promotions', 'member_workout_plans')`;
    expect(columns.map(row => row.table_name).sort()).toEqual([
      'exercises', 'member_workout_plans', 'promotions', 'video_categories', 'videos',
    ]);

    const policies = await sql`
      SELECT tablename, policyname, qual FROM pg_policies
      WHERE schemaname = 'public' AND cmd = 'SELECT'
        AND policyname IN (
          'Anyone can view public videos', 'Members can view allowed videos',
          'Anyone can view active categories', 'Staff read the movement library',
          'Anyone can view active promotions', 'Users can view own plans'
        )`;
    expect(policies).toHaveLength(6);
    for (const policy of policies) expect(policy.qual).toContain('archived_at IS NULL');

    const adminPolicies = await sql`
      SELECT policyname FROM pg_policies
      WHERE schemaname = 'public' AND tablename IN ('videos', 'video_categories', 'exercises', 'member_workout_plans')
        AND cmd = 'ALL' AND coalesce(qual, with_check) LIKE '%admin%'`;
    expect(adminPolicies.length).toBeGreaterThanOrEqual(4);
  } finally {
    await sql.end();
  }
});
