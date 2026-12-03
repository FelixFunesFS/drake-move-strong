import { describe, expect, test } from "bun:test";
import postgres from "postgres";
import { effectiveBillingReason, holdEndAction, holdWindow, planChangeKind, refundableCents, transferBillingStart } from "../supabase/functions/_shared/billingPolicy";
import { billingErrorResponse } from "../supabase/functions/_shared/billingErrors";

const now = new Date("2026-12-10T15:00:00Z");

describe("plan changes", () => {
  test("Foundation ($225) to Unlimited ($250) is an upgrade that starts now; the reverse waits for renewal", () => {
    expect(planChangeKind(225, 250)).toBe("upgrade");
    expect(planChangeKind(250, 225)).toBe("downgrade");
    expect(planChangeKind(250, 250)).toBe("same");
  });
});

describe("membership holds", () => {
  test("a hold starts when the paid cycle ends and lasts the approved number of weeks", () => {
    const { starts, ends } = holdWindow("2026-12-31T05:00:00Z", 4, now);
    expect(starts.toISOString()).toBe("2026-12-31T05:00:00.000Z");
    expect(ends.toISOString()).toBe("2027-01-28T05:00:00.000Z");
  });
  test("holds are limited to 1–12 weeks and need a future renewal date", () => {
    expect(() => holdWindow("2026-12-31T05:00:00Z", 0, now)).toThrow();
    expect(() => holdWindow("2026-12-31T05:00:00Z", 13, now)).toThrow();
    expect(() => holdWindow("2026-12-01T05:00:00Z", 4, now)).toThrow();
  });
  test("ending a hold early restores the renewal date before it starts and bills a new cycle once it has started", () => {
    const starts = new Date("2026-12-31T05:00:00Z"), ends = new Date("2027-01-28T05:00:00Z");
    expect(holdEndAction(now, starts, ends)).toBe("restore_renewal");
    expect(holdEndAction(new Date("2027-01-10T00:00:00Z"), starts, ends)).toBe("resume_now");
    expect(holdEndAction(new Date("2027-02-01T00:00:00Z"), starts, ends)).toBe("already_over");
  });
});

describe("refunds", () => {
  test("only what was paid and not yet refunded can be refunded", () => {
    expect(refundableCents({ amount_paid: 35000, refunded_amount: 0 })).toBe(35000);
    expect(refundableCents({ amount_paid: 35000, refunded_amount: 10000 })).toBe(25000);
    expect(refundableCents({ amount_paid: 4000, refunded_amount: 4000 })).toBe(0);
    expect(refundableCents({ amount_paid: 4000, refunded_amount: null })).toBe(4000);
  });
});

describe("safe billing messages", () => {
  test("policy, pilot and hold rules reach the member; unknown database errors stay generic", () => {
    expect(billingErrorResponse({ message: "Please review and accept the studio policies before purchasing." }).error).toBe("Please review and accept the studio policies before purchasing.");
    expect(billingErrorResponse({ message: "Your membership already includes unlimited classes." }).error).toBe("Your membership already includes unlimited classes.");
    expect(billingErrorResponse({ message: "You already have a hold request. Cancel it or contact the studio to change it." }).status).toBe(400);
    expect(billingErrorResponse({ message: 'relation "credit_packs" does not exist' }).error).toBe("Request failed");
  });
});

const url = process.env.SUPABASE_DB_URL;
test.skipIf(!url)("billing completion: members cannot run service functions or write holds, policies or refunds directly", async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const [fn] = await sql`select
      has_function_privilege('authenticated','public.process_billing_event(text,text,text,bigint,uuid,jsonb,jsonb,text,jsonb,jsonb)','EXECUTE') as process,
      has_function_privilege('authenticated','public.record_admin_refund_internal(uuid,uuid,integer,text,integer)','EXECUTE') as refund,
      has_function_privilege('authenticated','public.request_membership_hold_internal(uuid,text,integer,text)','EXECUTE') as hold_request,
      has_function_privilege('authenticated','public.set_membership_hold_internal(uuid,uuid,text,timestamptz,timestamptz,integer,text)','EXECUTE') as hold_set,
      has_function_privilege('authenticated','public.booking_entitlement_internal(uuid,text,timestamptz)','EXECUTE') as entitlement,
      has_function_privilege('anon','public.accept_studio_policy(uuid)','EXECUTE') as anon_accept,
      has_function_privilege('authenticated','public.accept_studio_policy(uuid)','EXECUTE') as member_accept`;
    expect([fn.process, fn.refund, fn.hold_request, fn.hold_set, fn.entitlement, fn.anon_accept]).toEqual([false, false, false, false, false, false]);
    expect(fn.member_accept).toBe(true);
    const writes = await sql`select t as table_name, has_table_privilege('authenticated', 'public.' || t, 'INSERT') as can_insert, has_table_privilege('anon', 'public.' || t, 'SELECT') as anon_read
      from unnest(array['membership_holds','policy_acceptances','studio_policies','consultation_requests','credit_packs']) t`;
    expect(writes.every(row => !row.can_insert && !row.anon_read)).toBe(true);
    const rls = await sql`select relname from pg_class where relnamespace='public'::regnamespace and relname in ('membership_holds','policy_acceptances','studio_policies','consultation_requests') and relrowsecurity`;
    expect(rls.length).toBe(4);
    const [links] = await sql`select count(*)::int as n from pg_constraint where conrelid='public.memberships'::regclass and contype='f' and confrelid='public.membership_plans'::regclass`;
    expect(links.n).toBe(1); // a second link would make plan lookups ambiguous for every screen
  } finally { await sql.end(); }
}, 30_000);

test.skipIf(!url)("booking checks the class time against approved holds, for direct bookings and waitlist promotion", async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  try {
    const rows = await sql`select proname, prosrc from pg_proc where pronamespace = 'public'::regnamespace and proname in ('booking_entitlement_internal', 'book_class_atomic', 'promote_waitlist_internal')`;
    const source = Object.fromEntries(rows.map(row => [row.proname, row.prosrc as string]));
    expect(source.booking_entitlement_internal).toContain("h.status = 'approved'");
    expect(source.booking_entitlement_internal).toContain(">= h.starts_at");
    expect(source.book_class_atomic).toContain("booking_entitlement_internal(v_user, _environment, v_s.start_time)");
    expect(source.promote_waitlist_internal).toContain("booking_entitlement_internal(v_w.user_id, v_env, v_s.start_time)");
    const [trigger] = await sql`select count(*)::int as n from pg_trigger where tgrelid = 'public.memberships'::regclass and tgname = 'expire_credits_on_membership_end'`;
    expect(trigger.n).toBe(1); // unused membership credits must not outlive a cancelled membership
  } finally { await sql.end(); }
}, 30_000);

describe("memberships carried over from PunchPass", () => {
  const at = (iso: string) => Date.parse(iso) / 1000;
  test("the first charge waits for the PunchPass renewal date by anchoring the four-week cycle there", () => {
    expect(transferBillingStart("2026-12-28", now)).toEqual({ kind: "anchor", at: at("2026-12-28T17:00:00Z") });
    expect(transferBillingStart("2026-12-11", now)).toEqual({ kind: "anchor", at: at("2026-12-11T17:00:00Z") });
  });
  test("a renewal date more than one cycle away delays billing instead", () => {
    expect(transferBillingStart("2027-01-05", now)).toEqual({ kind: "anchor", at: at("2027-01-05T17:00:00Z") }); // 26 days and 2 hours away
    expect(transferBillingStart("2027-01-06", now)).toEqual({ kind: "delay", at: at("2027-01-06T17:00:00Z") }); // just over 27 days
    expect(transferBillingStart("2027-02-20", now)).toEqual({ kind: "delay", at: at("2027-02-20T17:00:00Z") });
  });
  test("a renewal date that has passed, is under two hours away, or is unreadable means the payment is due today", () => {
    expect(transferBillingStart("2026-12-09", now)).toBeNull();
    expect(transferBillingStart("2026-12-10", now)).toEqual({ kind: "anchor", at: at("2026-12-10T17:00:00Z") }); // exactly two hours away still waits
    expect(transferBillingStart("2026-12-10", new Date("2026-12-10T15:00:01Z"))).toBeNull();
    expect(transferBillingStart("12/28/2026", now)).toBeNull();
  });
  test("the $0 invoice that starts a carried-over membership is not a paid cycle; real invoices keep their reason", () => {
    expect(effectiveBillingReason({ billing_reason: "subscription_create", amount_paid: 0 }, { status: "trialing" })).toBe("transfer_start");
    expect(effectiveBillingReason({ billing_reason: "subscription_create", amount_paid: 0 }, { status: "active", metadata: { transfer: "punchpass" } })).toBe("transfer_start");
    expect(effectiveBillingReason({ billing_reason: "subscription_create", amount_paid: 22500 }, { status: "active" })).toBe("subscription_create");
    expect(effectiveBillingReason({ billing_reason: "subscription_cycle", amount_paid: 22500 }, { status: "active", metadata: { transfer: "punchpass" } })).toBe("subscription_cycle");
  });
});
