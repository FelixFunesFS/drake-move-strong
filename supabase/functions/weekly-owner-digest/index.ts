// Monday-morning summary for the owner (cron job "weekly-owner-digest"). An admin can also send themselves a preview.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { APP_URL, emailShell, escapeHtml, formatStudio, formatUsd } from "../_shared/messageRenderer.ts";
import { studioDayStart } from "../_shared/messagingPolicy.ts";

const EMAIL_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM = "Drake Fitness <members@drake.fitness>";
const DAY = 86_400_000;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const bodySchema = z.object({ preview: z.boolean().default(false), environment: z.enum(["sandbox", "live"]).default("live") });
type Report = Record<string, number | unknown[] | null>;
const num = (value: unknown) => Number(value) || 0;

/** Monday 00:00 Eastern of the week containing `now`. */
function studioWeekStart(now: Date) {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(now);
  const sinceMonday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(weekday);
  return studioDayStart(new Date(studioDayStart(now).getTime() - sinceMonday * DAY + DAY / 2));
}

const row = (label: string, value: string, hint = "") =>
  `<tr><td style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:15px;color:#1A1A1A">${escapeHtml(label)}${hint ? `<br><span style="font-size:12px;color:#8a8a8a">${escapeHtml(hint)}</span>` : ""}</td><td align="right" style="padding:10px 0;border-bottom:1px solid #eeeeee;font-size:17px;font-weight:700;color:#0B4A52;white-space:nowrap">${escapeHtml(value)}</td></tr>`;
const section = (title: string, rows: string) =>
  `<h2 style="margin:26px 0 4px;font-family:'Arial Narrow',Arial,Helvetica,sans-serif;font-size:15px;letter-spacing:.08em;text-transform:uppercase;color:#1A1A1A">${escapeHtml(title)}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!supabaseUrl || !serviceKey || !lovableKey || !resendKey) return json({ error: "Digest service unavailable" }, 500);
  const db = createClient(supabaseUrl, serviceKey);

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  let { preview, environment } = parsed.data;
  let previewTo: string | null = null;
  const header = req.headers.get("Authorization") ?? "";
  if (header !== `Bearer ${serviceKey}` && authenticateCronRequest(req) !== null) {
    const { data, error } = await db.auth.getUser(header.replace(/^Bearer\s+/i, ""));
    if (error || !data.user) return json({ error: "Unauthorized" }, 401);
    const { data: isAdmin } = await db.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
    if (!isAdmin || !data.user.email) return json({ error: "Admin access required" }, 403);
    preview = true; previewTo = data.user.email;
  } else if (preview) {
    return json({ error: "Previews are sent from the Reports screen" }, 400);
  } else {
    environment = "live";
  }

  const { data: ops } = await db.from("ops_settings").select("owner_digest_email,weekly_digest_enabled").eq("id", 1).maybeSingle();
  if (!preview) {
    if (!ops?.weekly_digest_enabled || !ops.owner_digest_email) return json({ skipped: "digest is switched off" });
    const [members, payments] = await Promise.all([
      db.from("memberships").select("id", { count: "exact", head: true }).eq("environment", "live"),
      db.from("invoices").select("id", { count: "exact", head: true }).eq("environment", "live"),
    ]);
    if (!(members.count ?? 0) && !(payments.count ?? 0)) return json({ skipped: "no live members or payments yet" });
  }

  const now = new Date();
  const thisWeek = studioWeekStart(now);
  const to = preview ? now : thisWeek;
  const from = preview ? new Date(now.getTime() - 7 * DAY) : studioWeekStart(new Date(thisWeek.getTime() - DAY));
  const load = async (kind: string) => {
    const { data, error } = await db.rpc("admin_report", { _kind: kind, _environment: environment, _from: from.toISOString(), _to: to.toISOString() });
    if (error) throw new Error(`${kind}: ${error.message}`);
    return (data ?? {}) as Report;
  };
  let revenue: Report, attendance: Report, funnel: Report, members: Report, today: Report;
  try { [revenue, attendance, funnel, members, today] = await Promise.all(["revenue", "attendance", "funnel", "memberships", "today"].map(load)); }
  catch (error) { console.error("Digest report failed:", error); return json({ error: "Reports unavailable" }, 500); }

  const period = `${formatStudio(from.toISOString(), { month: "short", day: "numeric" })} – ${formatStudio(new Date(to.getTime() - 1).toISOString(), { month: "short", day: "numeric" })}`;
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
    (attention ? `<p style="margin:22px 0 0;padding:14px 16px;background:#FFF6E0;border-radius:10px;font-size:15px;line-height:1.5;color:#1A1A1A"><strong>Needs you:</strong> ${num(today.hold_requests)} hold request(s), ${num(today.consultation_requests)} consultation request(s), ${(today.past_due as unknown[] ?? []).length} past-due member(s).</p>` : "") +
    `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0 4px"><tr><td style="background:#F2B544;border-radius:10px"><a href="${APP_URL}/admin/reports" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#1A1A1A;text-decoration:none">Open full reports</a></td></tr></table>`;
  const subject = `${preview ? "[Preview] " : ""}Drake Fitness weekly summary: ${formatUsd(net)} collected, ${num(attendance.attended)} check-ins`;
  const html = emailShell({ title: subject, preheader: `${period}: ${formatUsd(net)} collected, ${num(members.active)} active members.`, heading: "Weekly summary", contentHtml: content,
    footerHtml: "Sent every Monday morning. Turn it off in Admin → Reports." });

  const recipient = previewTo ?? ops!.owner_digest_email!;
  const response = await fetch(EMAIL_GATEWAY, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": resendKey },
    body: JSON.stringify({ from: FROM, to: [recipient], subject, html }),
  });
  if (!response.ok) { console.error(`Digest email failed [${response.status}]: ${await response.text()}`); return json({ error: "The summary could not be sent" }, 502);
  }
  await response.body?.cancel();
  return json({ sent: true, to: recipient, period });
});
