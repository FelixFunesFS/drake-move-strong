// Twilio webhook for replies to (854) 220-0587. The webhook body cannot be trusted on its own, so the message is
// re-read from Twilio by its id before any consent change is applied.
import { createClient } from "npm:@supabase/supabase-js@2";
import { parseInboundSmsKeyword } from "../_shared/messagingPolicy.ts";

const GATEWAY = "https://connector-gateway.lovable.dev/twilio";
const escapeXml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const twiml = (message?: string) => new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${message ? `<Message>${escapeXml(message)}</Message>` : ""}</Response>`, { headers: { "Content-Type": "text/xml" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
  const form = await req.formData().catch(() => null);
  const sid = String(form?.get("MessageSid") ?? "");
  if (!/^(SM|MM)[0-9a-f]{32}$/i.test(sid)) return new Response("Bad Request", { status: 400 });

  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const twilioKey = Deno.env.get("TWILIO_API_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!lovableKey || !twilioKey || !supabaseUrl || !serviceKey) return new Response("Service unavailable", { status: 503 });
  const db = createClient(supabaseUrl, serviceKey);

  const lookup = await fetch(`${GATEWAY}/Messages/${sid}.json`, { headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": twilioKey } });
  if (!lookup.ok) { console.error(`Inbound text ${sid} could not be verified [${lookup.status}]`); return new Response("Forbidden", { status: 403 }); }
  const message = await lookup.json() as { direction?: string; from?: string; to?: string; body?: string };
  const { data: settings } = await db.from("app_settings").select("sms_sender_number").eq("id", 1).maybeSingle();
  if (message.direction !== "inbound" || !message.from || message.to !== settings?.sms_sender_number) return new Response("Forbidden", { status: 403 });

  const action = parseInboundSmsKeyword(message.body);
  if (action === "unknown") return twiml();
  if (action === "help") return twiml("Drake Fitness class reminders. Reply STOP to unsubscribe or call (843) 817-5420 for help. Msg & data rates may apply.");

  if (action === "opt_out") {
    const { error } = await db.from("communication_preferences").update({ sms_opt_in: false }).eq("sms_phone", message.from);
    if (error) console.error("STOP could not be saved:", error.message);
    return twiml("You are unsubscribed from Drake Fitness texts. Reply START to opt back in.");
  }
  // START only restores consent that was given in the app for this same number.
  const { data: restored, error } = await db.from("communication_preferences").update({ sms_opt_in: true }).eq("sms_phone", message.from).eq("consent_version", "drake-sms-v1").select("user_id");
  if (error) console.error("START could not be saved:", error.message);
  return twiml(restored?.length ? "You are opted in to Drake Fitness class texts. Reply STOP to opt out." : "To get Drake Fitness texts, turn them on in the member app under Membership & Billing.");
});
