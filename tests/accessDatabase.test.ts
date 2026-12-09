import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('test mode is limited to staff and listed test accounts, in the database', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const functions = await sql`
      select p.proname, p.prosrc, has_function_privilege('authenticated', p.oid, 'EXECUTE') as member, has_function_privilege('anon', p.oid, 'EXECUTE') as visitor
        from pg_proc p where p.pronamespace = 'public'::regnamespace
         and p.proname in ('environment_access_internal', 'pilot_access_internal', 'book_class_atomic', 'reserve_billing_checkout', 'claim_member_import', 'audit_billing_settings', 'enqueue_membership_dunning_event', 'protect_profile_email')`;
    const named = Object.fromEntries(functions.map(row => [row.proname, row]));
    expect(Object.keys(named).length).toBe(8);
    expect(named.environment_access_internal.member).toBe(false);
    // Both lists are matched on the confirmed sign-in email, never on the editable profile email.
    for (const name of ['environment_access_internal', 'pilot_access_internal']) {
      expect(named[name].prosrc).toContain('auth.users');
      expect(named[name].prosrc).toContain('email_confirmed_at IS NOT NULL');
      expect(named[name].prosrc).not.toContain('profiles');
    }
    expect(named.book_class_atomic.prosrc).toContain('IF NOT public.environment_access_internal(v_user, _environment) THEN RAISE EXCEPTION');
    expect(named.reserve_billing_checkout.prosrc).toContain('IF NOT public.environment_access_internal(_user_id, _environment) THEN RAISE EXCEPTION');
    expect(named.claim_member_import.prosrc).toContain("IF NOT public.environment_access_internal(v_uid, _environment) THEN RETURN jsonb_build_object('claimed', false)");
    for (const name of ['audit_billing_settings', 'enqueue_membership_dunning_event', 'protect_profile_email']) {
      expect(named[name].member).toBe(false);
      expect(named[name].visitor).toBe(false);
    }

    const policies = await sql`select policyname, cmd, qual from pg_policies where schemaname = 'public' and tablename = 'test_accounts'`;
    expect(policies.length).toBe(1);
    expect(policies[0].qual).toContain("has_role(auth.uid(), 'admin'");
    const [guard] = await sql`select count(*)::int as n from pg_trigger where tgrelid = 'public.profiles'::regclass and tgname = 'protect_profile_email'`;
    expect(guard.n).toBe(1);
  } finally {
    await sql.end();
  }
});

test.skipIf(!url)('VIP videos and workout plans follow the plan, not its name', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const plans = await sql`select name, billing_price_key, vip_access from public.membership_plans`;
    const vip = plans.filter(plan => plan.vip_access).map(plan => plan.billing_price_key ?? plan.name).sort();
    expect(vip).toEqual(['VIP Unlimited', 'drake_longevity_four_week']);
    expect(plans.find(plan => plan.billing_price_key === 'drake_foundation_four_week')!.vip_access).toBe(false);
    const [fn] = await sql`select prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname = 'can_access_video'`;
    expect(fn.prosrc).toContain('mp.vip_access');
    expect(fn.prosrc).not.toContain("'VIP Unlimited'");
    expect(fn.prosrc).toContain('auth.uid() IS DISTINCT FROM _user_id');
  } finally {
    await sql.end();
  }
});

test.skipIf(!url)('visitors cannot read studio settings or the assistant notes, or write contact entries directly', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [grants] = await sql`
      select has_table_privilege('anon', 'public.app_settings', 'SELECT') as settings,
             has_table_privilege('anon', 'public.chatbot_knowledge', 'SELECT') as notes,
             has_table_privilege('anon', 'public.contact_submissions', 'INSERT') as contact_visitor,
             has_table_privilege('authenticated', 'public.contact_submissions', 'INSERT') as contact_member,
             has_function_privilege('anon', 'public.public_schedule_source()', 'EXECUTE') as schedule_switch`;
    expect(grants).toEqual({ settings: false, notes: false, contact_visitor: false, contact_member: false, schedule_switch: true });
    const policies = await sql`
      select tablename, cmd, roles::text[] as roles, coalesce(qual, with_check) as rule from pg_policies
       where schemaname = 'public' and tablename in ('app_settings', 'chatbot_knowledge', 'contact_submissions')`;
    // Four admin-only read/manage policies, plus the owner's "mark handled" update on enquiries.
    expect(policies.length).toBe(5);
    const [enquiry] = await sql`
      select has_column_privilege('authenticated', 'public.contact_submissions', 'status', 'UPDATE') as status,
             has_column_privilege('authenticated', 'public.contact_submissions', 'message', 'UPDATE') as message,
             has_column_privilege('authenticated', 'public.contact_submissions', 'email', 'UPDATE') as email`;
    expect(enquiry).toEqual({ status: true, message: false, email: false });
    const consent = await sql`select column_name, column_default from information_schema.columns
      where table_schema='public' and table_name='contact_submissions' and column_name like 'sms_%' order by column_name`;
    expect(consent.map(row => row.column_name)).toEqual(['sms_consent_text', 'sms_consented_at', 'sms_inquiry_consent', 'sms_marketing_consent']);
    expect(consent.find(row => row.column_name === 'sms_inquiry_consent')!.column_default).toBe('false');
    expect(consent.find(row => row.column_name === 'sms_marketing_consent')!.column_default).toBe('false');
    for (const policy of policies) {
      expect(policy.roles).toEqual(['authenticated']);
      expect(policy.rule).toContain("has_role(auth.uid(), 'admin'");
    }
  } finally {
    await sql.end();
  }
});
