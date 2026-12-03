// Hourly messaging sweep (cron job "messaging-hourly-sweep"): queues reminders and sequence steps, runs maintenance,
// delivers the queue and alerts the operator when deliveries or payment events are failing.
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { sendOpsAlert } from "../_shared/opsAlerts.ts";

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Messaging service unavailable" }, 500);
  const db = createClient(supabaseUrl, serviceKey);

  const header = req.headers.get("Authorization") ?? "";
  if (header !== `Bearer ${serviceKey}` && authenticateCronRequest(req) !== null) {
    const { data, error } = await db.auth.getUser(header.replace(/^Bearer\s+/i, ""));
    if (error || !data.user) return json({ error: "Unauthorized" }, 401);
    const { data: isAdmin } = await db.rpc("has_role", { _user_id: data.user.id, _role: "admin" });
    if (!isAdmin) return json({ error: "Admin access required" }, 403);
  }

  const { data: sweep, error: sweepError } = await db.rpc("run_messaging_sweep");
  if (sweepError) {
    console.error("Messaging sweep failed:", sweepError.message);
    await sendOpsAlert(db, "sweep", "Drake Fitness: hourly messaging sweep failed", `<p>The hourly sweep that queues reminders and sequence emails failed.</p><p><strong>Error:</strong> ${sweepError.message}</p><p>Open Admin → Messaging → Activity and press “Run sweep now”. If it fails again, see the runbook section “Messaging sweep”.</p>`);
    return json({ error: "Sweep failed" }, 500);
  }

  let delivery: unknown = null;
  try {
    const response = await fetch(`${supabaseUrl}/functions/v1/process-messaging-outbox`, { method: "POST", headers: { Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" }, body: "{}" });
    delivery = response.ok ? await response.json() : { error: `Delivery worker [${response.status}]` };
    if (!response.ok) console.error("Delivery worker failed:", response.status, await response.text());
  } catch (error) {
    console.error("Delivery worker unreachable:", error);
    delivery = { error: "Delivery worker unreachable" };
  }

  // Health check: messages that exhausted their retries, or queue items stuck for hours.
  const since = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const [exhausted, stuck] = await Promise.all([
    db.from("domain_events").select("id,event_type,last_error", { count: "exact" }).eq("status", "failed").gte("created_at", since).limit(5),
    db.from("domain_events").select("id", { count: "exact", head: true }).eq("status", "pending").lt("next_attempt_at", new Date(Date.now() - 3 * 3_600_000).toISOString()),
  ]);
  const failing = (exhausted.data ?? []).filter(row => row.last_error);
  if ((exhausted.count ?? 0) > 0 || (stuck.count ?? 0) > 0) {
    await sendOpsAlert(db, "messaging", "Drake Fitness: automated messages need attention",
      `<p><strong>${exhausted.count ?? 0}</strong> message(s) failed in the last 24 hours and <strong>${stuck.count ?? 0}</strong> have been waiting more than 3 hours.</p>` +
      (failing.length ? `<ul>${failing.map(row => `<li>${row.event_type}: ${String(row.last_error).slice(0, 160)}</li>`).join("")}</ul>` : "") +
      `<p>Review them in Admin → Messaging → Activity. See the runbook section “Email or text delivery failing”.</p>`);
  }
  return json({ sweep, delivery, failed_last_24h: exhausted.count ?? 0, waiting_over_3h: stuck.count ?? 0 });
});
