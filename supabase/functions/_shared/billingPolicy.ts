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
