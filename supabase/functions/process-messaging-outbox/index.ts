import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { canSendMessage } from "../_shared/messagingPolicy.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const EMAIL_TEMPLATES: Record<string, { subject: string; heading: string; body: string }> = {
  "booking.confirmed": {
    subject: "You're booked for class at Drake Fitness",
    heading: "Class Spot Confirmed",
    body: "Your spot is reserved. View or manage your upcoming classes anytime in the Drake Fitness member portal.",
    ctaLabel: "Open My Bookings",
    ctaUrl: "https://www.drake.fitness/member/bookings",
  },
  "booking.cancelled": {
    subject: "Class reservation cancelled — Drake Fitness",
    heading: "Reservation Cancelled",
    body: "Your class reservation has been cancelled and any eligible class credit has been returned to your account.",
    ctaLabel: "Open My Bookings",
    ctaUrl: "https://www.drake.fitness/member/bookings",
  },
  "class.reminder_24h": {
    subject: "Reminder: Your Drake Fitness class is tomorrow",
    heading: "Class Tomorrow",
    body: "Just a friendly reminder that you're signed up for class tomorrow at 95 Tall Oak Ave, Suite 102 (or Zoom if online). Need to adjust? Manage your spot in the member portal.",
    ctaLabel: "View My Bookings",
    ctaUrl: "https://www.drake.fitness/member/bookings",
  },
  "class.reminder_2h": {
    subject: "Starting soon: Your Drake Fitness class is in 2 hours",
    heading: "See You Soon",
    body: "Your class starts in about 2 hours. Bring water and arrive a few minutes early so we can get started on time.",
    ctaLabel: "View Class Details",
    ctaUrl: "https://www.drake.fitness/member/bookings",
  },
  "waitlist.promoted": {
    subject: "You're in! A spot opened up at Drake Fitness",
    heading: "Moved Off the Waitlist",
    body: "Good news — a spot opened up and you've been automatically moved into the class. View your reservation anytime in the member portal.",
    ctaLabel: "View My Bookings",
    ctaUrl: "https://www.drake.fitness/member/bookings",
  },
  "payment.failed": {
    subject: "Action needed: Update your Drake Fitness payment method",
    heading: "Membership Payment Issue",
    body: "We couldn't process your latest membership renewal. Please update your payment method in the billing portal so your class bookings stay uninterrupted.",
    ctaLabel: "Update Payment Method",
    ctaUrl: "https://www.drake.fitness/member/billing",
  },
  "drip.intro_welcome_day0": {
    subject: "Welcome to Drake Fitness — Your 2 Free Classes",
    heading: "Welcome to Drake Fitness",
    body: "Your 2-Class Intro Experience is ready. Sign up and show up at 95 Tall Oak Ave, Suite 102 (or join us on Zoom).",
    ctaLabel: "Book Your First Class",
    ctaUrl: "https://www.drake.fitness/member/bookings",
  },
  "drip.intro_checkin_day3": {
    subject: "Ready for your next class at Drake Fitness?",
    heading: "Keep Your Momentum Going",
    body: "Use your remaining intro class credit this week. Reserve your spot in seconds from the member portal.",
    ctaLabel: "See Upcoming Classes",
    ctaUrl: "https://www.drake.fitness/member/bookings",
  },
  "drip.intro_offer_day7": {
    subject: "Unlock your first month Unlimited for $125 (50% off)",
    heading: "First Month Unlimited — $125",
    body: "Loved your intro classes? Lock in your first 4 weeks of Longevity Unlimited for $125 (50% off the regular $250 rate).",
    ctaLabel: "Claim $125 First Month",
    ctaUrl: "https://www.drake.fitness/member/billing",
  },
  "drip.promo_welcome": {
    subject: "You are in — Next steps at Drake Fitness",
    heading: "Welcome to Drake Fitness",
    body: "Thanks for signing up! Open the member portal to sign your waiver and reserve your first class.",
    ctaLabel: "Open Member Portal",
    ctaUrl: "https://www.drake.fitness/member/dashboard",
  },
  "drip.promo_reminder": {
    subject: "Book your first session at 95 Tall Oak Ave",
    heading: "Your Spot Is Waiting",
    body: "Classes are capped at 12 in studio and 10 on Zoom. Reserve your next session right from your phone.",
    ctaLabel: "Book a Class",
    ctaUrl: "https://www.drake.fitness/member/bookings",
  },
};

const TWILIO_GATEWAY_URL = "https://connector-gateway.lovable.dev/twilio/Messages.json";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const resendApiKey = Deno.env.get("RESEND_API_KEY");
  const authHeader = req.headers.get("Authorization") ?? "";

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  // Require service role key or authenticated admin user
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

  const { data: settings } = await adminClient
    .from("app_settings")
    .select("sms_sending_enabled, sms_sender_number")
    .limit(1)
    .maybeSingle();
  const smsSendingEnabled = Boolean(settings?.sms_sending_enabled);
  const smsSenderNumber = settings?.sms_sender_number ?? "";
  const lovableApiKey = Deno.env.get("LOVABLE_API_KEY");
  const twilioApiKey = Deno.env.get("TWILIO_API_KEY");

  const { data: events, error: fetchErr } = await adminClient
    .from("domain_events")
    .select("*")
    .in("status", ["pending", "failed"])
    .lte("next_attempt_at", new Date().toISOString())
    .lt("attempts", 5)
    .order("created_at", { ascending: true })
    .limit(25);

  if (fetchErr) {
    return new Response(JSON.stringify({ error: fetchErr.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let processed = 0;
  let suppressed = 0;
  let failed = 0;

  for (const evt of events ?? []) {
    const template = EMAIL_TEMPLATES[evt.event_type];
    if (!template || !evt.user_id) {
      await adminClient
        .from("domain_events")
        .update({ status: "skipped", processed_at: new Date().toISOString() })
        .eq("id", evt.id);
      continue;
    }

    const [{ data: profile }, { data: prefs }] = await Promise.all([
      adminClient.from("profiles").select("email, first_name, phone").eq("id", evt.user_id).maybeSingle(),
      adminClient.from("communication_preferences").select("*").eq("user_id", evt.user_id).maybeSingle(),
    ]);

    const emailDecision = canSendMessage({
      channel: "email",
      category: "transactional",
      preferences: prefs,
      smsSendingEnabled,
      recipient: profile?.email,
    });

    if (!emailDecision.allowed) {
      await adminClient.from("message_deliveries").insert({
        domain_event_id: evt.id,
        user_id: evt.user_id,
        channel: "email",
        template_key: evt.event_type,
        recipient: profile?.email ?? "",
        provider: "system",
        status: "suppressed",
        suppression_reason: emailDecision.reason,
      });
      await adminClient
        .from("domain_events")
        .update({ status: "processed", processed_at: new Date().toISOString(), attempts: evt.attempts + 1 })
        .eq("id", evt.id);
      suppressed += 1;
      continue;
    }

    if (!resendApiKey) {
      await adminClient.from("message_deliveries").insert({
        domain_event_id: evt.id,
        user_id: evt.user_id,
        channel: "email",
        template_key: evt.event_type,
        recipient: profile!.email,
        provider: "resend",
        status: "suppressed",
        suppression_reason: "missing_resend_api_key",
      });
      await adminClient
        .from("domain_events")
        .update({ status: "processed", processed_at: new Date().toISOString(), attempts: evt.attempts + 1 })
        .eq("id", evt.id);
      suppressed += 1;
      continue;
    }

    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: "Drake Fitness <noreply@drake.fitness>",
          to: [profile!.email],
          subject: template.subject,
          html: `<h2>${template.heading}</h2><p>Hi ${profile?.first_name || "there"},</p><p>${template.body}</p><p><a href="${template.ctaUrl ?? "https://www.drake.fitness/member/bookings"}">${template.ctaLabel ?? "Open Member Portal"}</a></p>`,
        }),
      });
      const resBody = await res.json();
      if (!res.ok) throw new Error(resBody?.message || `Resend HTTP ${res.status}`);

      await adminClient.from("message_deliveries").insert({
        domain_event_id: evt.id,
        user_id: evt.user_id,
        channel: "email",
        template_key: evt.event_type,
        recipient: profile!.email,
        provider: "resend",
        provider_message_id: resBody?.id ?? null,
        status: "sent",
      });
      await adminClient
        .from("domain_events")
        .update({ status: "processed", processed_at: new Date().toISOString(), attempts: evt.attempts + 1, last_error: null })
        .eq("id", evt.id);
      processed += 1;

      // Optional SMS delivery (strictly gated by A2P toggle, opt-in, E.164, and 9 PM–8 AM ET quiet hours)
      const smsRecipient = prefs?.sms_phone ?? profile?.phone ?? null;
      const isMarketing = evt.event_type.startsWith("drip.");
      const smsDecision = canSendMessage({
        channel: "sms",
        category: isMarketing ? "marketing" : "transactional",
        preferences: prefs
          ? {
              sms_transactional: prefs.sms_opt_in,
              sms_marketing: prefs.sms_opt_in,
            }
          : null,
        smsSendingEnabled,
        recipient: smsRecipient,
      });

      if (smsDecision.allowed && smsSenderNumber && lovableApiKey && twilioApiKey) {
        try {
          const smsRes = await fetch(TWILIO_GATEWAY_URL, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${lovableApiKey}`,
              "X-Connection-Api-Key": twilioApiKey,
              "Content-Type": "application/x-www-form-urlencoded",
            },
            body: new URLSearchParams({
              To: smsRecipient!,
              From: smsSenderNumber,
              Body: `Drake Fitness: ${template.heading} — ${template.body} Reply STOP to opt out.`,
            }),
          });
          const smsBody = await smsRes.json().catch(() => ({}));
          if (!smsRes.ok) throw new Error(smsBody?.message || `Twilio HTTP ${smsRes.status}`);
          await adminClient.from("message_deliveries").insert({
            domain_event_id: evt.id,
            user_id: evt.user_id,
            channel: "sms",
            template_key: evt.event_type,
            recipient: smsRecipient!,
            provider: "twilio",
            provider_message_id: smsBody?.sid ?? null,
            status: "sent",
          });
        } catch (smsErr) {
          await adminClient.from("message_deliveries").insert({
            domain_event_id: evt.id,
            user_id: evt.user_id,
            channel: "sms",
            template_key: evt.event_type,
            recipient: smsRecipient!,
            provider: "twilio",
            status: "failed",
            error_message: smsErr instanceof Error ? smsErr.message : "SMS send failed",
          });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Delivery failed";
      const nextRetry = new Date(Date.now() + 5 * 60 * 1000 * (evt.attempts + 1)).toISOString();
      await adminClient.from("message_deliveries").insert({
        domain_event_id: evt.id,
        user_id: evt.user_id,
        channel: "email",
        template_key: evt.event_type,
        recipient: profile!.email,
        provider: "resend",
        status: "failed",
        error_message: msg,
      });
      await adminClient
        .from("domain_events")
        .update({ status: "failed", attempts: evt.attempts + 1, next_attempt_at: nextRetry, last_error: msg })
        .eq("id", evt.id);
      failed += 1;
    }
  }

  return new Response(JSON.stringify({ processed, suppressed, failed, total: events?.length ?? 0 }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});