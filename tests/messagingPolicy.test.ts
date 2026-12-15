import { describe, expect, test } from "bun:test";
import { canSendMessage, isInQuietHours, marketingCapReached, nextQuietHoursEnd, parseInboundSmsKeyword, studioDayStart } from "../supabase/functions/_shared/messagingPolicy";
import { buildClassIcs, fillTemplate, renderEmail, renderSms, resolveCtaUrl, type MessageTemplate, transferVars } from "../supabase/functions/_shared/messageRenderer";

const optedIn = { email_opt_in: true, email_marketing: true, sms_opt_in: true };
const daytime = new Date("2026-12-04T18:00:00Z"); // 1:00 PM ET
const night = new Date("2026-12-04T03:30:00Z"); // 10:30 PM ET

describe("messaging policy", () => {
  test("quiet hours run 9 PM to 8 AM Eastern", () => {
    expect(isInQuietHours(new Date("2026-12-04T01:59:00Z"))).toBe(false);
    expect(isInQuietHours(new Date("2026-12-04T02:00:00Z"))).toBe(true);
    expect(isInQuietHours(new Date("2026-12-04T12:59:00Z"))).toBe(true);
    expect(isInQuietHours(new Date("2026-12-04T13:00:00Z"))).toBe(false);
    expect(nextQuietHoursEnd(night).toISOString()).toBe("2026-12-04T13:00:00.000Z");
    expect(studioDayStart(daytime).toISOString()).toBe("2026-12-04T05:00:00.000Z");
  });

  test("essential emails always send; reminders and marketing follow the member's switches", () => {
    const off = { email_opt_in: false, email_marketing: false, sms_opt_in: false };
    expect(canSendMessage({ channel: "email", category: "essential", preferences: off, smsSendingEnabled: false, recipient: "a@b.co", now: night }).allowed).toBe(true);
    expect(canSendMessage({ channel: "email", category: "reminder", preferences: off, smsSendingEnabled: false, recipient: "a@b.co", now: daytime })).toEqual({ allowed: false, reason: "email_reminders_off" });
    expect(canSendMessage({ channel: "email", category: "marketing", preferences: off, smsSendingEnabled: false, recipient: "a@b.co", now: daytime })).toEqual({ allowed: false, reason: "email_marketing_unsubscribed" });
    expect(canSendMessage({ channel: "email", category: "marketing", preferences: null, smsSendingEnabled: false, recipient: "a@b.co", now: daytime }).allowed).toBe(true);
  });

  test("marketing email waits for 8 AM instead of sending overnight, and stops at the daily cap", () => {
    const decision = canSendMessage({ channel: "email", category: "marketing", preferences: optedIn, smsSendingEnabled: false, recipient: "a@b.co", now: night });
    expect(decision.allowed).toBe(false);
    expect(decision.retryAt?.toISOString()).toBe("2026-12-04T13:00:00.000Z");
    expect(marketingCapReached(0, 1)).toBe(false);
    expect(marketingCapReached(1, 1)).toBe(true);
  });

  test("texts need a registered sender, opt-in, a valid number, daytime, and are never marketing", () => {
    const base = { channel: "sms" as const, category: "reminder" as const, preferences: optedIn, recipient: "+18435550123", now: daytime };
    expect(canSendMessage({ ...base, smsSendingEnabled: true }).allowed).toBe(true);
    expect(canSendMessage({ ...base, smsSendingEnabled: false }).reason).toBe("sms_globally_disabled_a2p_pending");
    expect(canSendMessage({ ...base, smsSendingEnabled: true, preferences: { sms_opt_in: false } }).reason).toBe("sms_not_opted_in");
    expect(canSendMessage({ ...base, smsSendingEnabled: true, recipient: "8435550123" }).reason).toBe("invalid_e164_phone");
    expect(canSendMessage({ ...base, smsSendingEnabled: true, now: night }).reason).toBe("quiet_hours_et");
    expect(canSendMessage({ ...base, smsSendingEnabled: true, category: "marketing" }).reason).toBe("sms_marketing_not_sent");
  });

  test("STOP, START and HELP replies are recognised", () => {
    expect(parseInboundSmsKeyword(" stop ")).toBe("opt_out");
    expect(parseInboundSmsKeyword("Unsubscribe")).toBe("opt_out");
    expect(parseInboundSmsKeyword("START")).toBe("opt_in");
    expect(parseInboundSmsKeyword("help")).toBe("help");
    expect(parseInboundSmsKeyword("see you tomorrow")).toBe("unknown");
  });
});

describe("message rendering", () => {
  const template: MessageTemplate = {
    key: "booking.confirmed", category: "essential", subject: "You're booked: {{class_name}}", heading: "You're booked",
    body: "Hi {{first_name}},\n\nSee you at {{class_time}}. {{refund_line}}\n\n{{class_location}}", cta_label: "View my bookings", cta_path: "/member/bookings", sms_body: "Drake Fitness: {{class_name}} at {{class_time}}.",
  };

  test("placeholders are filled and empty ones leave no gaps", () => {
    expect(fillTemplate("Hi {{first_name}}. {{refund_line}} Done", { first_name: "Sam" })).toBe("Hi Sam. Done");
  });

  test("member-provided text cannot inject HTML, and links stay on the member app", () => {
    const email = renderEmail(template, { first_name: "<script>alert(1)</script>", class_name: "KB Strong", class_time: "9:00 AM", class_location: "Where: Zoom. Join link: https://zoom.us/j/123" }, { unsubscribeUrl: "https://www.drake.fitness/unsubscribe?token=t" });
    expect(email.html).not.toContain("<script>");
    expect(email.html).toContain("&lt;script&gt;");
    expect(email.html).toContain('href="https://zoom.us/j/123"');
    expect(email.html).toContain('href="https://www.drake.fitness/member/bookings"');
    expect(email.subject).toBe("You're booked: KB Strong");
    expect(resolveCtaUrl("https://evil.example", {})).toBeNull();
    expect(resolveCtaUrl("pay", { pay_url: "https://invoice.stripe.com/i/abc" })).toBe("https://invoice.stripe.com/i/abc");
  });

  test("only reminder and marketing emails carry an unsubscribe link", () => {
    const unsubscribeUrl = "https://www.drake.fitness/unsubscribe?token=t";
    expect(renderEmail(template, {}, { unsubscribeUrl }).html).not.toContain("Unsubscribe</a>");
    expect(renderEmail({ ...template, category: "marketing" }, {}, { unsubscribeUrl }).html).toContain(`href="${unsubscribeUrl}"`);
  });

  test("failed-payment copy without an SMS body remains email-only", () => {
    const billing: MessageTemplate = { ...template, key: "billing.failed_day0", subject: "Action needed: update your card", heading: "Your payment did not go through", body: "Please update your card.", cta_label: "Update my card", cta_path: "/member/billing", sms_body: null };
    expect(renderSms(billing, {})).toBeNull();
    expect(renderEmail(billing, {}).text).toContain("Please update your card.");
    expect(renderEmail(billing, {}).text).toContain("https://www.drake.fitness/member/billing");
  });

  test("texts end with STOP instructions and invites carry the class time", () => {
    expect(renderSms(template, { class_name: "KB Strong", class_time: "9:00 AM" })).toBe("Drake Fitness: KB Strong at 9:00 AM. Reply STOP to opt out.");
    expect(renderSms({ ...template, sms_body: null }, {})).toBeNull();
    expect(buildClassIcs({ uid: "b1", title: "KB Strong", start: "2026-12-05T14:00:00Z", end: "2026-12-05T15:00:00Z", location: "Zoom" })).toContain("DTSTART:20261205T140000Z");
  });
});

describe("PunchPass transfer wording", () => {
  const base = { email: "pat@example.com", credits: 5, next_billing_date: "2026-12-31", credits_expire_on: null, billing_started_at: null };
  const foundation = { name: "Foundation / Gold", price: 225, unlimited_classes: false };
  const at = new Date("2026-12-10T15:00:00Z");
  test("remaining classes and the first payment date are spelled out", () => {
    const vars = transferVars(base, foundation, at);
    expect(vars.transfer_line).toBe("Your 5 remaining classes from PunchPass are waiting in your new account, good through Thursday, December 31.");
    expect(vars.billing_line).toContain("continues at $225.00 every 4 weeks");
    expect(vars.billing_line).toContain("first payment here is on Thursday, December 31");
    expect(vars.recipient_email).toBe("pat@example.com");
  });
  test("one class is singular; unlimited members are told their classes carry over", () => {
    expect(transferVars({ ...base, credits: 1 }, foundation, at).transfer_line).toContain("1 remaining class from PunchPass is waiting");
    expect(transferVars({ ...base, credits: 0 }, { name: "Longevity / VIP Unlimited", price: 250, unlimited_classes: true }, at).transfer_line).toContain("unlimited classes carry over");
  });
  test("no billing sentence once the card is on file or for pack-only members; no date once it has passed", () => {
    expect(transferVars({ ...base, billing_started_at: "2026-12-11T00:00:00Z" }, foundation, at).billing_line).toBe("");
    expect(transferVars({ ...base, next_billing_date: null, credits_expire_on: "2027-03-01" }, null, at).billing_line).toBe("");
    expect(transferVars({ ...base, next_billing_date: "2026-12-01" }, foundation, at).billing_line).not.toContain("first payment here");
  });
});
