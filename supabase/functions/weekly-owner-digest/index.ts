import { renderOwnerDigest } from "../_shared/ownerDigest.ts";
// Monday-morning summary for the owner (cron job "weekly-owner-digest"). An admin can also send themselves a preview.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { formatStudio } from "../_shared/messageRenderer.ts";
import { studioDayStart } from "../_shared/messagingPolicy.ts";

const EMAIL_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const FROM = "Drake Fitness <members@drake.fitness>";
const DAY = 86_400_000;
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const bodySchema = z.object({ preview: z.boolean().default(false), environment: z.enum(["sandbox", "live"]).default("live") });
type Report = Record<string, number | unknown[] | null>;

/** Monday 00:00 Eastern of the week containing `now`. */
function studioWeekStart(now: Date) {
  const weekday = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(now);
  const sinceMonday = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(weekday);
  return studioDayStart(new Date(studioDayStart(now).getTime() - sinceMonday * DAY + DAY / 2));
}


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
  const rendered = renderOwnerDigest({ revenue, attendance, funnel, members, today, period, environment });
  const subject = `${preview ? "[Preview] " : ""}${rendered.subject}`;
  const html = rendered.html;

  const recipient = previewTo ?? ops?.owner_digest_email;
  if (!recipient) return json({ error: "No owner email configured" }, 400);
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
