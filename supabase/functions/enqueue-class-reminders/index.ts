import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";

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
  const isCronCall = authenticateCronRequest(req) === null;
  if (!isServiceCall && !isCronCall) {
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

  // Also advance due drip sequence enrollments in the same sweep
  let enqueuedDrips = 0;
  const { data: dueEnrollments } = await adminClient
    .from("sequence_enrollments")
    .select("id, user_id, current_step, sequence_id, message_sequences(steps, is_active)")
    .eq("status", "active")
    .lte("next_send_at", new Date().toISOString())
    .limit(50);

  for (const enr of dueEnrollments ?? []) {
    const seq = Array.isArray(enr.message_sequences) ? enr.message_sequences[0] : enr.message_sequences;
    const steps = Array.isArray(seq?.steps) ? seq.steps : [];
    const step = steps[enr.current_step];
    if (!seq?.is_active || !step?.template_key) {
      await adminClient
        .from("sequence_enrollments")
        .update({ status: "completed", completed_at: new Date().toISOString() })
        .eq("id", enr.id);
      continue;
    }

    await adminClient.from("domain_events").upsert(
      {
        event_type: step.template_key,
        user_id: enr.user_id,
        entity_type: "sequence_enrollment",
        entity_id: enr.id,
        payload: { enrollment_id: enr.id, step: enr.current_step },
        idempotency_key: `drip:${enr.id}:step:${enr.current_step}`,
      },
      { onConflict: "idempotency_key", ignoreDuplicates: true },
    );
    enqueuedDrips += 1;

    const nextStep = steps[enr.current_step + 1];
    if (!nextStep) {
      await adminClient
        .from("sequence_enrollments")
        .update({ current_step: enr.current_step + 1, status: "completed", completed_at: new Date().toISOString() })
        .eq("id", enr.id);
    } else {
      const deltaDays = Math.max(1, Number(nextStep.day_offset || 1) - Number(step.day_offset || 0));
      const nextSend = new Date(Date.now() + deltaDays * 24 * 60 * 60 * 1000).toISOString();
      await adminClient
        .from("sequence_enrollments")
        .update({ current_step: enr.current_step + 1, next_send_at: nextSend })
        .eq("id", enr.id);
    }
  }

  let outboxResult: unknown = null;
  try {
    const outboxRes = await fetch(`${supabaseUrl}/functions/v1/process-messaging-outbox`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceRoleKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    if (outboxRes.ok) {
      outboxResult = await outboxRes.json();
    } else {
      console.error("process-messaging-outbox trigger failed:", outboxRes.status, await outboxRes.text());
    }
  } catch (err) {
    console.error("process-messaging-outbox trigger error:", err);
  }

  return new Response(JSON.stringify({ enqueued24h, enqueued2h, enqueuedDrips, outboxResult }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});