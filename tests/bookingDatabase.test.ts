import { expect, test } from 'bun:test';
import postgres from 'postgres';

const url = process.env.SUPABASE_DB_URL;

test.skipIf(!url)('members cannot create or change reservations outside the checked booking functions', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const memberWrites = await sql`select tablename, policyname, cmd from pg_policies where schemaname='public' and tablename in ('bookings','waitlist') and cmd in ('INSERT','UPDATE','ALL') and coalesce(qual,'') || coalesce(with_check,'') not like '%has_role%'`;
    expect(memberWrites.length).toBe(0);
    const [grants] = await sql`select has_table_privilege('anon','public.bookings','SELECT') as anon_bookings, has_table_privilege('anon','public.memberships','SELECT') as anon_memberships, has_table_privilege('anon','public.user_roles','SELECT') as anon_roles, has_table_privilege('authenticated','public.waitlist','INSERT') as member_waitlist_insert, has_table_privilege('anon','public.class_schedules','SELECT') as anon_schedule`;
    expect(grants.anon_bookings).toBe(false);
    expect(grants.anon_memberships).toBe(false);
    expect(grants.anon_roles).toBe(false);
    expect(grants.member_waitlist_insert).toBe(false);
    expect(grants.anon_schedule).toBe(true);
  } finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('booking functions only write credit entries the ledger accepts, and a cancelled class can be re-booked', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [constraint] = await sql`select pg_get_constraintdef(oid) as def from pg_constraint where conname='credit_ledger_entry_type_check'`;
    const allowed = [...constraint.def.matchAll(/'([a-z_]+)'::text/g)].map(match => match[1]);
    const functions = await sql`select proname, prosrc from pg_proc where pronamespace='public'::regnamespace and proname in ('book_class_atomic','cancel_booking_atomic','promote_waitlist_internal','cancel_class_session')`;
    expect(functions.length).toBe(4);
    for (const fn of functions) {
      const written = [...fn.prosrc.matchAll(/entry_type[^)]*\)\s*VALUES\s*\([^;]*?'(use|refund|grant|expire|manual_adjust|booking_deduction|booking_refund)'/gi)].map(match => match[1]);
      expect(fn.prosrc).not.toContain('booking_deduction');
      expect(fn.prosrc).not.toContain('booking_refund');
      for (const entry of written) expect(allowed).toContain(entry);
    }
    const [index] = await sql`select indexdef from pg_indexes where schemaname='public' and indexname='bookings_one_active_per_class'`;
    expect(index.indexdef).toContain("status <> 'cancelled'");
    const [legacy] = await sql`select count(*)::int as n from pg_constraint where conname='bookings_user_id_schedule_id_key'`;
    expect(legacy.n).toBe(0);
  } finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('internal wallet and waitlist helpers are not callable by members; check-in tools need sign-in', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [access] = await sql`select
      has_function_privilege('authenticated','public.promote_waitlist_internal(uuid)','EXECUTE') as promote,
      has_function_privilege('authenticated','public.wallet_balance_internal(uuid,text)','EXECUTE') as wallet,
      has_function_privilege('authenticated','public.booking_entitlement_internal(uuid,text,timestamptz)','EXECUTE') as entitlement,
      has_function_privilege('anon','public.self_checkin(text)','EXECUTE') as anon_checkin,
      has_function_privilege('anon','public.kiosk_roster()','EXECUTE') as anon_kiosk,
      has_function_privilege('anon','public.book_class_atomic(uuid,text)','EXECUTE') as anon_book,
      has_function_privilege('authenticated','public.self_checkin(text)','EXECUTE') as member_checkin,
      has_table_privilege('authenticated','public.ops_settings','SELECT') as ops_grant`;
    expect(access.promote).toBe(false);
    expect(access.wallet).toBe(false);
    expect(access.entitlement).toBe(false);
    expect(access.anon_checkin).toBe(false);
    expect(access.anon_kiosk).toBe(false);
    expect(access.anon_book).toBe(false);
    expect(access.member_checkin).toBe(true);
    const policies = await sql`select policyname from pg_policies where schemaname='public' and tablename='ops_settings' and coalesce(qual,'') not like '%has_role%'`;
    expect(policies.length).toBe(0);
  } finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)('booking, waitlist, capacity editing and reports use the shared effective class count', async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const functions = await sql`select proname, prosrc from pg_proc where pronamespace='public'::regnamespace and proname in ('class_effective_bookings','book_class_atomic','promote_waitlist_internal','update_class_session','report_attendance_internal')`;
    const source = Object.fromEntries(functions.map(fn => [fn.proname, fn.prosrc]));
    expect(source.class_effective_bookings).toContain('COALESCE(_native_bookings, 0)');
    expect(source.class_effective_bookings).toContain('COALESCE(_capacity, 0) - _source_spots_remaining');
    expect(source.book_class_atomic).toContain('v_count := COALESCE(v_s.booked_count, 0)');
    expect(source.book_class_atomic).not.toContain('SET booked_count = v_count + 1');
    expect(source.promote_waitlist_internal).toContain('SELECT booked_count INTO v_count FROM public.class_schedules');
    expect(source.update_class_session).toContain('v_taken := COALESCE(v_s.booked_count, 0)');
    expect(source.report_attendance_internal).toContain('public.class_effective_bookings(cs.capacity');
    const triggers = await sql`select tgname from pg_trigger where not tgisinternal and tgname in ('trg_sync_booking_occupancy','trg_sync_schedule_occupancy')`;
    expect(triggers.map(trigger => trigger.tgname).sort()).toEqual(['trg_sync_booking_occupancy', 'trg_sync_schedule_occupancy']);
  } finally { await sql.end(); }
}, 30_000);
