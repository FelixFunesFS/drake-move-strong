import { brandedEmail, emailButton } from "./emailDesign.ts";
import { alertRecipients, type AlertAudience } from "./alertPolicy.ts";
/** Operator alerts for failing background work, sent through the email connector and rate-limited per topic. */
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/resend/emails";
const FROM = "Drake Fitness Alerts <intake@drake.fitness>";
const MIN_HOURS_BETWEEN_ALERTS = 6;

/** `throttle: false` is for one-off notices (a member request) that must each be delivered. */
export async function sendOpsAlert(db: SupabaseClient, topic: string, subject: string, bodyHtml: string, options: { throttle?: boolean; audience?: AlertAudience } = {}): Promise<boolean> {
  const name = `alert:${topic}`;
  const throttle = options.throttle !== false;
  try {
    if (throttle) {
      const { data: state } = await db.from("sync_status").select("last_alert_at").eq("name", name).maybeSingle();
      if (state?.last_alert_at && Date.now() - new Date(state.last_alert_at).getTime() < MIN_HOURS_BETWEEN_ALERTS * 3_600_000) return false;
    }
    const [{ data: ops }, { data: app }] = await Promise.all([
      db.from("ops_settings").select("alert_email,owner_digest_email").eq("id", 1).maybeSingle(),
      db.from("app_settings").select("member_communications_locked").eq("id", 1).maybeSingle(),
    ]);
    const recipients = alertRecipients(options.audience ?? "technical", ops, app?.member_communications_locked !== false);
    const lovableKey = Deno.env.get("LOVABLE_API_KEY");
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!lovableKey || !resendKey || recipients.length === 0) { console.warn("Alert skipped: email connection or recipients missing"); return false; }
    const response = await fetch(GATEWAY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": resendKey },
      body: JSON.stringify({ from: FROM, to: recipients, subject, html: brandedEmail({ title: subject, preheader: "The studio has an update that needs your attention.", heading: subject, eyebrow: "Studio operations", contentHtml: bodyHtml + emailButton("Open the owner dashboard", "https://www.drake.fitness/admin/dashboard") }) }),
    });
    if (!response.ok) { console.error(`Alert email failed [${response.status}]: ${await response.text()}`); return false; }
    if (!throttle) return true;
    const now = new Date().toISOString();
    await db.from("sync_status").upsert({ name, last_attempt_at: now, last_alert_at: now, alerted: true, last_error: subject, rows_written: 0, rows_expected: 0, source: "ops-alert" }, { onConflict: "name" });
    return true;
  } catch (error) {
    console.error("Alert error:", error);
    return false;
  }
}
