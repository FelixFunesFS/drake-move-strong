/** Pure billing rules shared by the billing services and their tests. */
export const PLAN_KEYS = ["drake_foundation_four_week", "drake_longevity_four_week"] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];
export const HOLD_MIN_WEEKS = 1;
export const HOLD_MAX_WEEKS = 12;
const WEEK_MS = 7 * 86_400_000;

/** Moving to a dearer plan starts now (prorated); moving to a cheaper one waits for the next renewal. */
export function planChangeKind(currentPrice: number, targetPrice: number): "upgrade" | "downgrade" | "same" {
  if (targetPrice > currentPrice) return "upgrade";
  if (targetPrice < currentPrice) return "downgrade";
  return "same";
}

/** A hold starts when the paid cycle ends, so the member keeps what they paid for. */
export function holdWindow(paidThrough: string | Date, weeks: number, now = new Date()) {
  if (!Number.isInteger(weeks) || weeks < HOLD_MIN_WEEKS || weeks > HOLD_MAX_WEEKS) throw new Error("A hold lasts 1 to 12 weeks.");
  const starts = new Date(paidThrough);
  if (Number.isNaN(starts.getTime()) || starts.getTime() <= now.getTime()) throw new Error("This membership has no upcoming renewal date to hold from.");
  return { starts, ends: new Date(starts.getTime() + weeks * WEEK_MS) };
}

/** Ending a hold before it began restores the original renewal date; ending it midway bills a new cycle now. */
export function holdEndAction(now: Date, starts: Date, ends: Date): "restore_renewal" | "resume_now" | "already_over" {
  if (now.getTime() < starts.getTime()) return "restore_renewal";
  if (now.getTime() < ends.getTime()) return "resume_now";
  return "already_over";
}

export function refundableCents(invoice: { amount_paid: number; refunded_amount: number | null }) {
  return Math.max(0, invoice.amount_paid - (invoice.refunded_amount ?? 0));
}

/** A $0 first invoice while a carried-over membership waits for its first charge is not a paid cycle, so it must not grant class credits. */
export function effectiveBillingReason(invoice: { billing_reason?: string | null; amount_paid?: number | null }, subscriptionStatus?: string | null): string | null {
  if (invoice.billing_reason === "subscription_create" && !invoice.amount_paid && subscriptionStatus === "trialing") return "trial_start";
  return invoice.billing_reason ?? null;
}

/**
 * First charge for a membership carried over from PunchPass: on its PunchPass renewal date, so nobody pays twice for the same weeks.
 * The payment provider needs at least 48 hours' notice, and a renewal date that has already passed means the charge is due today (null).
 * Returns a Unix time rounded up to the hour, so a retried checkout asks for the same moment.
 */
export function transferFirstChargeAt(nextBillingDate: string, now = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nextBillingDate)) return null;
  const target = Date.parse(`${nextBillingDate}T17:00:00Z`); // midday in Charleston
  if (Number.isNaN(target) || target <= now.getTime()) return null;
  return Math.ceil(Math.max(target, now.getTime() + 49 * 3_600_000) / 3_600_000) * 3600;
}
