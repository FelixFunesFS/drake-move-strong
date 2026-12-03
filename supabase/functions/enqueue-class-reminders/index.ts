import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") ?? "";
  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const isServiceCall = authHeader === `Bearer ${serviceRoleKey}`;
  if (!isServiceCall) {
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const { data: isAdmin } = await adminClient.rpc("has_role", {
      _user_id: userData.user.id,
      _role: "admin",
    });
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  const now = Date.now();
  const windows = [
    {
      eventType: "class.reminder_24h",
      from: new Date(now + 23 * 60 * 60 * 1000).toISOString(),
      to: new Date(now + 25 * 60 * 60 * 1000).toISOString(),
    },
    {
      eventType: "class.reminder_2h",
      from: new Date(now + 90 * 60 * 1000).toISOString(),
      to: new Date(now + 150 * 60 * 1000).toISOString(),
    },
  ];

  let enqueued24h = 0;
  let enqueued2h = 0;

  for (const win of windows) {
    const { data: schedules, error: schedErr } = await adminClient
      .from("class_schedules")
      .select("id, start_time")
      .eq("status", "scheduled")
      .gte("start_time", win.from)
      .lte("start_time", win.to);

    if (schedErr || !schedules?.length) continue;
    const scheduleIds = schedules.map((s) => s.id);

    const { data: bookings } = await adminClient
      .from("bookings")
      .select("id, user_id, schedule_id")
      .in("schedule_id", scheduleIds)
      .eq("status", "confirmed");

    if (!bookings?.length) continue;

    const rows = bookings.map((b) => ({
      event_type: win.eventType,
      user_id: b.user_id,
      entity_type: "booking",
      entity_id: b.id,
      payload: { booking_id: b.id, schedule_id: b.schedule_id },
      idempotency_key: `${win.eventType}:${b.id}`,
    }));

    const { data: inserted } = await adminClient
      .from("domain_events")
      .upsert(rows, { onConflict: "idempotency_key", ignoreDuplicates: true })
      .select("id");

    if (win.eventType === "class.reminder_24h") enqueued24h += inserted?.length ?? 0;
    else enqueued2h += inserted?.length ?? 0;
  }

  return new Response(JSON.stringify({ enqueued24h, enqueued2h }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});