import { describe, expect, test } from "bun:test";
import postgres from "postgres";
import { holdEndAction, holdWindow, planChangeKind, refundableCents } from "../supabase/functions/_shared/billingPolicy";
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

test.skipIf(!url)("a class inside an approved hold cannot be booked; classes before and after can", async () => {
  if (!url) return;
  const sql = postgres(url, { max: 1, prepare: false });
  class Rollback extends Error {}
  try {
    await sql.begin(async tx => {
      const [member] = await tx`select id from public.profiles order by created_at limit 1`;
      const [plan] = await tx`select id from public.membership_plans where billing_price_key = 'drake_longevity_four_week'`;
      const [membership] = await tx`insert into public.memberships (user_id, plan_id, status, environment, stripe_subscription_id, billing_period_end)
        values (${member.id}, ${plan.id}, 'active', 'sandbox', 'sub_hold_rule_check', now() + interval '10 days') returning id`;
      await tx`insert into public.membership_holds (user_id, membership_id, environment, weeks, reason, status, starts_at, ends_at)
        values (${member.id}, ${membership.id}, 'sandbox', 2, 'Rule check', 'approved', now() + interval '10 days', now() + interval '24 days')`;
      await tx`set local role service_role`;
      const [before] = await tx`select blocked, unlimited from public.booking_entitlement_internal(${member.id}, 'sandbox', now() + interval '5 days')`;
      const [inside] = await tx`select blocked, unlimited from public.booking_entitlement_internal(${member.id}, 'sandbox', now() + interval '12 days')`;
      const [after] = await tx`select blocked, unlimited from public.booking_entitlement_internal(${member.id}, 'sandbox', now() + interval '25 days')`;
      expect(before).toEqual({ blocked: null, unlimited: true });
      expect(inside.blocked).toContain("on hold");
      expect(inside.unlimited).toBe(false);
      expect(after).toEqual({ blocked: null, unlimited: true });
      throw new Rollback();
    });
  } catch (error) { if (!(error instanceof Rollback)) throw error; }
  finally { await sql.end(); }
}, 30_000);
