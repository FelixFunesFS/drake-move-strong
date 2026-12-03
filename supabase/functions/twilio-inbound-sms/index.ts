import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { parseInboundSmsKeyword } from "../_shared/messagingPolicy.ts";

function twiml(message?: string): Response {
  const body = message
    ? `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${message}</Message></Response>`
    : `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`;
  return new Response(body, { headers: { "Content-Type": "text/xml" } });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const form = await req.formData();
  const from = String(form.get("From") ?? "").trim();
  const body = String(form.get("Body") ?? "").trim();
  const action = parseInboundSmsKeyword(body);

  if (!from || action === "unknown") {
    return twiml();
  }

  const adminClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const digits = from.replace(/\D/g, "").slice(-10);
  const { data: profiles } = await adminClient
    .from("profiles")
    .select("id, phone")
    .ilike("phone", `%${digits}%`)
    .limit(5);

  if (action === "opt_out") {
    for (const p of profiles ?? []) {
      await adminClient
        .from("communication_preferences")
        .upsert(
          {
            user_id: p.id,
            sms_transactional: false,
            sms_marketing: false,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
    }
    return twiml("You are unsubscribed from Drake Fitness SMS alerts. Reply START anytime to opt back in.");
  }

  if (action === "opt_in") {
    for (const p of profiles ?? []) {
      await adminClient
        .from("communication_preferences")
        .upsert(
          {
            user_id: p.id,
            sms_transactional: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
    }
    return twiml("Welcome back! You are opted in to Drake Fitness class SMS reminders. Reply STOP to opt out.");
  }

  return twiml("Drake Fitness: Reply STOP to unsubscribe or call (843) 817-5420 for help.");
});