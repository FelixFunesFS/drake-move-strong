import { APP_URL, emailShell, escapeHtml, formatUsd } from "./messageRenderer.ts";
import { emailButton } from "./emailDesign.ts";
export type DigestReport = Record<string, number | unknown[] | null>;
const num = (value: unknown) => Number(value) || 0;
const row = (label: string, value: string, hint = "") =>
  `<tr><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:15px;color:#1A1A1A">${escapeHtml(label)}${hint ? `<br><span style="font-size:12px;color:#4A5555">${escapeHtml(hint)}</span>` : ""}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:17px;font-weight:700;color:#0B4A52;white-space:nowrap">${escapeHtml(value)}</td></tr>`;
const section = (title: string, rows: string) =>
  `<h2 style="margin:26px 0 4px;font-family:'Arial Narrow',Arial,Helvetica,sans-serif;font-size:15px;text-transform:uppercase;color:#1A1A1A">${escapeHtml(title)}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>`;

export function renderOwnerDigest(input: { revenue: DigestReport; attendance: DigestReport; funnel: DigestReport; members: DigestReport; today: DigestReport; period: string; environment: "sandbox" | "live" }) {
  const { revenue, attendance, funnel, members, today, period, environment } = input;
  const net = num(revenue.collected_cents) - num(revenue.refunded_cents);
  const fill = num(attendance.capacity) ? Math.round((100 * num(attendance.booked)) / num(attendance.capacity)) : 0;
  const conversion = num(funnel.intro) ? Math.round((100 * num(funnel.paid_from_intro)) / num(funnel.intro)) : 0;
  const attention = num(today.hold_requests) + num(today.consultation_requests) + (today.past_due as unknown[] ?? []).length;
  const content =
    `<p style="margin:0 0 6px;font-size:16px;line-height:1.6;color:#1A1A1A">Here is how the studio did for <strong>${escapeHtml(period)}</strong>${environment === "sandbox" ? " (test-mode data)" : ""}.</p>` +
    section("Revenue", row("Collected", formatUsd(net), num(revenue.refunded_cents) ? `after ${formatUsd(num(revenue.refunded_cents))} in refunds` : `${num(revenue.payments_count)} payments`) +
      row("Recurring revenue (every 4 weeks)", formatUsd(num(revenue.recurring_now_cents)), `new ${formatUsd(num(revenue.new_cents))} · lost ${formatUsd(num(revenue.churned_cents))}`) +
      row("Failed payments", String(num(revenue.failed_payments)), `${num(revenue.recovered_payments)} recovered`) +
      row("Outstanding balance", formatUsd(num(revenue.outstanding_cents)), `${num(revenue.open_invoices)} unpaid invoice${num(revenue.open_invoices) === 1 ? "" : "s"}`)) +
    section("Members", row("Active memberships", String(num(members.active)), `${num(members.past_due)} past due · ${num(members.on_hold)} on hold · ${num(members.ending)} ending`) +
      row("Intro sign-ups", String(num(funnel.intro)), `${num(funnel.signups)} new accounts`) +
      row("Intro to paid", `${conversion}%`, `${num(funnel.paid_from_intro)} of ${num(funnel.intro)} · target ${num(funnel.target_pct)}%`)) +
    section("Classes", row("Classes run", String(num(attendance.sessions)), `${num(attendance.cancelled_sessions)} cancelled`) +
      row("Check-ins", String(num(attendance.attended)), `${num(attendance.booked)} bookings · ${num(attendance.no_show)} no-shows`) +
      row("Average fill", `${fill}%`, `${num(attendance.waitlist_promoted)} booked from the waitlist`)) +
    (attention ? `<p style="margin:22px 0 0;padding:14px 16px;background:#E4F0F0;border-radius:4px;font-size:15px;line-height:1.5;color:#1A1A1A"><strong>Needs you:</strong> ${num(today.hold_requests)} hold request(s), ${num(today.consultation_requests)} consultation request(s), ${(today.past_due as unknown[] ?? []).length} past-due member(s).</p>` : "") +
    emailButton("Open full reports", `${APP_URL}/admin/reports`);
  const subject = `Drake Fitness weekly summary: ${formatUsd(net)} collected, ${num(attendance.attended)} check-ins`;
  const html = emailShell({ title: subject, preheader: `${period}: ${formatUsd(net)} collected, ${num(members.active)} active members.`, heading: "Weekly summary", contentHtml: content,
    footerHtml: "Sent every Monday morning. Turn it off in Admin → Reports." });

  return { subject, html };
}
