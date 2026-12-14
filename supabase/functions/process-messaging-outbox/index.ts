import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { authenticateCronRequest } from "../_shared/cron-auth.ts";
import { canSendMessage, marketingCapReached, nextQuietHoursEnd, studioDayStart, NON_ESSENTIAL_SMS_WINDOW_DAYS, smsFrequencyCapReached } from "../_shared/messagingPolicy.ts";
import {
  APP_URL, SAMPLE_VARS, STUDIO_ADDRESS, buildClassIcs, formatStudio, formatUsd, renderEmail, renderSms, transferVars,
  type MessageTemplate, type TemplateVars,
} from "../_shared/messageRenderer.ts";
import { isOwnerInquiry, inquiryVars, inquiryReplyTo, ownerRecipients, type InquiryRow } from "../_shared/ownerInquiry.ts";
import { createStripeClient } from "../_shared/stripe.ts";

const EMAIL_GATEWAY = "https://connector-gateway.lovable.dev/resend/emails";
const SMS_GATEWAY = "https://connector-gateway.lovable.dev/twilio/Messages.json";
const FROM = "Drake Fitness <members@drake.fitness>";
const REPLY_TO = "ddrake311@gmail.com";

type Db = SupabaseClient;
interface DomainEvent { id: string; event_type: string; user_id: string | null; entity_type: string; entity_id: string; created_at: string; payload: Record<string, unknown>; attempts: number; max_attempts: number }
interface StoredTemplate extends MessageTemplate { is_active: boolean }

/** Base64 of the UTF-8 bytes; btoa alone rejects characters such as dashes and accents in class names. */
const toBase64 = (text: string) => btoa(Array.from(new TextEncoder().encode(text), byte => String.fromCharCode(byte)).join(""));
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const bodySchema = z.object({
  action: z.enum(["process", "preview", "test"]).default("process"),
  template_key: z.string().regex(/^[a-z0-9_.]+$/).max(80).optional(),
  draft: z.object({
    subject: z.string().min(3).max(200), heading: z.string().min(2).max(120), body: z.string().min(10).max(4000),
    cta_label: z.string().max(60).nullable(), cta_path: z.string().max(200).nullable(), sms_body: z.string().max(300).nullable(),
  }).optional(),
});

async function authorize(req: Request, db: Db, serviceKey: string) {
  const header = req.headers.get("Authorization") ?? "";
  if (header === `Bearer ${serviceKey}` || authenticateCronRequest(req) === null) return { all: true, admin: true, email: null as string | null, userId: null as string | null };
  const { data, error } = await db.auth.getUser(header.replace(/^Bearer\s+/i, ""));
  if (error || !data.user) return null;
  const { data: roles } = await db.from("user_roles").select("role").eq("user_id", data.user.id);
  const held = new Set((roles ?? []).map(row => row.role));
  // Members may only flush their own queued messages (instant booking confirmations).
  return { all: held.has("admin") || held.has("coach"), admin: held.has("admin"), email: data.user.email ?? null, userId: data.user.id };
}

async function isLockExempt(db: any, userId: string | null, email: string) {
  const address = (email ?? "").toLowerCase();
  if (!address) return false;
  const { data: test } = await db.from("test_accounts").select("email").eq("email", address).maybeSingle();
  if (test) return true;
  if (!userId) return false;
  const { data: roles } = await db.from("user_roles").select("role").eq("user_id", userId).in("role", ["admin", "coach", "front_desk"]);
  return (roles ?? []).length > 0;
}

async function sendEmail(message: { to: string; subject: string; html: string; text: string; headers?: Record<string, string>; attachments?: { filename: string; content: string }[]; cc?: string[]; replyTo?: string; idempotencyKey?: string }) {
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!lovableKey || !resendKey) throw new Error("Email connection is not configured");
  const response = await fetch(EMAIL_GATEWAY, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": resendKey, ...(message.idempotencyKey ? { "Idempotency-Key": message.idempotencyKey } : {}) },
    body: JSON.stringify({ from: FROM, reply_to: message.replyTo ?? REPLY_TO, to: [message.to], cc: message.cc, subject: message.subject, html: message.html, text: message.text, headers: message.headers, attachments: message.attachments }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`Email provider [${response.status}]: ${raw.slice(0, 300)}`);
  try { return (JSON.parse(raw) as { id?: string }).id ?? null; } catch { return null; }
}

async function sendSms(to: string, from: string, text: string) {
  const lovableKey = Deno.env.get("LOVABLE_API_KEY");
  const twilioKey = Deno.env.get("TWILIO_API_KEY");
  if (!lovableKey || !twilioKey) throw new Error("Text message connection is not configured");
  const response = await fetch(SMS_GATEWAY, {
    method: "POST",
    headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": twilioKey, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: to, From: from, Body: text }),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`Text provider [${response.status}]: ${raw.slice(0, 300)}`);
  try { return (JSON.parse(raw) as { sid?: string }).sid ?? null; } catch { return null; }
}

/** Gathers what a template needs. `skip` means the message is no longer relevant (class cancelled, invoice paid, ...). */
async function buildContext(db: Db, event: DomainEvent, firstName: string | null) {
  const payload = event.payload ?? {};
  const vars: TemplateVars = { first_name: firstName?.trim() || "there" };
  let templateKey = event.event_type;
  let ics: string | null = null;

  if (event.entity_type === "sequence_enrollment" && typeof payload.enrollment_id === "string") {
    const { data: enrollment } = await db.from("sequence_enrollments").select("status").eq("id", payload.enrollment_id).maybeSingle();
    if (!enrollment || ["cancelled", "paused"].includes(enrollment.status)) return { skip: "sequence_stopped" as const };
  }

  if (typeof payload.schedule_id === "string") {
    const { data: session } = await db.from("class_schedules")
      .select("id,start_time,end_time,status,instructor_name,class_id,classes(is_online,class_types(name))").eq("id", payload.schedule_id).maybeSingle();
    if (!session) return { skip: "class_removed" as const };
    const cls = session.classes as unknown as { is_online: boolean | null; class_types: { name: string } | null } | null;
    if (event.event_type.startsWith("class.reminder") || event.event_type === "booking.confirmed" || event.event_type === "waitlist.promoted") {
      if (session.status !== "scheduled") return { skip: "class_not_running" as const };
      if (typeof payload.booking_id === "string") {
        const { data: booking } = await db.from("bookings").select("status").eq("id", payload.booking_id).maybeSingle();
        if (booking?.status !== "confirmed") return { skip: "booking_no_longer_active" as const };
      }
    }
    const online = Boolean(cls?.is_online);
    let joinUrl: string | null = null;
    if (online && !["class.cancelled", "booking.cancelled"].includes(event.event_type)) {
      const { data: link } = await db.from("class_join_links").select("join_url").eq("class_id", session.class_id).maybeSingle();
      joinUrl = link?.join_url ?? null;
    }
    vars.class_name = cls?.class_types?.name ?? "your class";
    vars.class_day = formatStudio(session.start_time, { weekday: "short", month: "short", day: "numeric" });
    vars.class_time = formatStudio(session.start_time, { hour: "numeric", minute: "2-digit" });
    vars.instructor = session.instructor_name || "your Drake Fitness instructor";
    vars.class_location = online ? (joinUrl ? `Where: Zoom. Join link: ${joinUrl}` : "Where: Zoom (online).") : `Where: ${STUDIO_ADDRESS}. Arrive a few minutes early.`;
    if (typeof payload.previous_start === "string") vars.old_time = `${formatStudio(payload.previous_start, { weekday: "short", month: "short", day: "numeric" })} at ${formatStudio(payload.previous_start, { hour: "numeric", minute: "2-digit" })}`;
    if (["booking.confirmed", "waitlist.promoted"].includes(event.event_type) && typeof payload.booking_id === "string") {
      ics = buildClassIcs({ uid: payload.booking_id, title: `${vars.class_name} — Drake Fitness`, start: session.start_time, end: session.end_time, location: online ? (joinUrl ?? "Zoom (online)") : STUDIO_ADDRESS });
    }
  }
  vars.reason = typeof payload.reason === "string" && payload.reason.trim() ? `Reason: ${payload.reason.trim().replace(/\.$/, "")}.` : "";
  vars.refund_line = Number(payload.refunded_credits) > 0 ? "Your class credit has been returned to your account." : "";
  if (payload.credits != null) vars.credits = Number(payload.credits);
  if (payload.milestone != null) vars.milestone = Number(payload.milestone);
  if (payload.years != null) vars.years = Number(payload.years);
  if (typeof payload.expires_at === "string") vars.expires_on = formatStudio(payload.expires_at, { month: "long", day: "numeric" });
  if (typeof payload.hold_start === "string") vars.hold_start = formatStudio(payload.hold_start, { weekday: "long", month: "long", day: "numeric" });
  if (typeof payload.hold_end === "string") vars.hold_end = formatStudio(payload.hold_end, { weekday: "long", month: "long", day: "numeric" });
  if (typeof payload.effective_date === "string") vars.effective_date = formatStudio(payload.effective_date, { weekday: "long", month: "long", day: "numeric" });
  if (typeof payload.new_plan === "string") vars.new_plan = payload.new_plan;
  vars.note = typeof payload.note === "string" && payload.note.trim() ? `Note from the studio: ${payload.note.trim()}` : "";

  if (typeof payload.import_id === "string") {
    const { data: transfer } = await db.from("member_imports").select("email,status,plan_key,credits,next_billing_date,credits_expire_on,billing_started_at").eq("id", payload.import_id).maybeSingle();
    if (!transfer) return { skip: "import_removed" as const };
    if (event.event_type === "migration.invite" && transfer.status === "claimed") return { skip: "already_activated" as const };
    const { data: plan } = transfer.plan_key ? await db.from("membership_plans").select("name,price,unlimited_classes").eq("billing_price_key", transfer.plan_key).maybeSingle() : { data: null };
    Object.assign(vars, transferVars(transfer, plan));
  }

  if (typeof payload.invoice_id === "string") {
    const { data: invoice } = await db.from("invoices").select("status,amount_due,amount_paid,hosted_invoice_url,description,membership_id,memberships(membership_plans(name))").eq("id", payload.invoice_id).maybeSingle();
    if (!invoice) return { skip: "invoice_removed" as const };
    if (event.event_type === "balance.due" && invoice.status !== "open") return { skip: "balance_settled" as const };
    const planName = (invoice.memberships as unknown as { membership_plans: { name: string } | null } | null)?.membership_plans?.name ?? invoice.description ?? null;
    vars.amount_paid = formatUsd(invoice.amount_paid);
    vars.amount_due = formatUsd(Math.max(0, invoice.amount_due - invoice.amount_paid));
    vars.plan_line = planName ? ` for ${planName}` : "";
    vars.pay_url = invoice.hosted_invoice_url;
  }

  if (typeof payload.membership_id === "string") {
    const { data: membership } = await db.from("memberships")
      .select("id,status,environment,billing_period_end,cancel_at_period_end,stripe_subscription_id,membership_plans(name,price)").eq("id", payload.membership_id).maybeSingle();
    if (!membership) return { skip: "membership_removed" as const };
    const plan = membership.membership_plans as unknown as { name: string; price: number } | null;
    vars.plan_name = plan?.name ?? "Drake Fitness";
    vars.price = plan ? formatUsd(Math.round(Number(plan.price) * 100)) : "";
    if (membership.billing_period_end) vars.renewal_date = formatStudio(membership.billing_period_end, { weekday: "long", month: "long", day: "numeric" });
    if (event.event_type.startsWith("billing.failed")) {
      if (membership.status !== "past_due") return { skip: "payment_resolved" as const };
      const { data: open } = await db.from("invoices").select("amount_due,amount_paid").eq("membership_id", membership.id).eq("status", "open").order("created_at", { ascending: false }).limit(1).maybeSingle();
      vars.amount_line = open ? ` of ${formatUsd(Math.max(0, open.amount_due - open.amount_paid))}` : "";
    }
    if (event.event_type === "billing.renewal_notice") {
      if (membership.status !== "active" || membership.cancel_at_period_end) return { skip: "not_renewing" as const };
      // Same notice slot: if the saved card expires before the renewal date, warn about that instead.
      if (membership.stripe_subscription_id && (membership.environment === "sandbox" || membership.environment === "live")) {
        try {
          const subscription = await createStripeClient(membership.environment).subscriptions.retrieve(membership.stripe_subscription_id, { expand: ["default_payment_method", "customer.invoice_settings.default_payment_method"] });
          // deno-lint-ignore no-explicit-any
          const method: any = subscription.default_payment_method ?? (subscription.customer as any)?.invoice_settings?.default_payment_method;
          if (method?.card && Date.UTC(method.card.exp_year, method.card.exp_month, 1) <= new Date(membership.billing_period_end!).getTime()) templateKey = "billing.card_expiring";
        } catch (error) {
          console.warn("Card expiry check skipped:", error instanceof Error ? error.message : error);
        }
      }
    }
  }
  return { vars, templateKey, ics };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceKey) return json({ error: "Messaging service unavailable" }, 500);
  const db = createClient(supabaseUrl, serviceKey);

  const caller = await authorize(req, db, serviceKey);
  if (!caller) return json({ error: "Unauthorized" }, 401);
  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const { action, template_key: templateKey, draft } = parsed.data;

  const { data: templateRows, error: templateError } = await db.from("message_templates").select("key,category,subject,heading,body,cta_label,cta_path,sms_body,is_active");
  if (templateError) return json({ error: "Templates unavailable" }, 500);
  const templates = new Map((templateRows as StoredTemplate[]).map(row => [row.key, row]));
  const { data: ownerSettings, error: ownerSettingsError } = await db.from('ops_settings').select('lead_alert_email,lead_alert_cc').eq('id', 1).single();
  if (ownerSettingsError) return json({ error: 'Owner email settings unavailable' }, 500);

  if (action !== "process") {
    if (!caller.admin) return json({ error: "Admin access required" }, 403);
    const stored = templateKey ? templates.get(templateKey) : undefined;
    // An email still being written in the sequence builder has no stored template: preview it as the "tips and offers" email it will become.
    const unsaved: StoredTemplate | undefined = action === "preview" && !templateKey && draft ? { key: "custom.draft", category: "marketing", is_active: true, ...draft } : undefined;
    if (!stored && !unsaved) return json({ error: "Template not found" }, 404);
    const template = stored ? (draft ? { ...stored, ...draft } : stored) : unsaved!;
    const rendered = renderEmail(template, SAMPLE_VARS, { unsubscribeUrl: `${APP_URL}/unsubscribe?token=sample` });
    if (action === "preview") return json({ subject: rendered.subject, html: rendered.html, sms: renderSms(template, SAMPLE_VARS) });
    if (!caller.email) return json({ error: "Sign in as an admin to send a test" }, 400);
    try {
      await sendEmail({ to: caller.email, subject: `[Test] ${rendered.subject}`, html: rendered.html, text: rendered.text });
      return json({ sent: true, to: caller.email });
    } catch (error) {
      console.error("Test email failed:", error instanceof Error ? error.message : error);
      return json({ error: error instanceof Error ? error.message : "Test email failed" }, 502);
    }
  }

  const { data: settings } = await db.from("app_settings").select("sms_sending_enabled,sms_sender_number,marketing_daily_cap,member_communications_locked").eq("id", 1).maybeSingle();
  const { data: claimed, error: claimError } = await db.rpc("claim_domain_events", { _limit: caller.all ? 40 : 10, _user_id: caller.all ? null : caller.userId });
  if (claimError) { console.error("Claim failed:", claimError.message); return json({ error: "Could not read the message queue" }, 500); }

  const counts = { claimed: (claimed ?? []).length, sent: 0, suppressed: 0, deferred: 0, skipped: 0, failed: 0 };
  const finish = (id: string, status: "processed" | "skipped", note: string | null = null) =>
    db.from("domain_events").update({ status, processed_at: new Date().toISOString(), locked_at: null, last_error: note }).eq("id", id);
  const defer = (event: DomainEvent, until: Date) =>
    db.from("domain_events").update({ status: "pending", locked_at: null, next_attempt_at: until.toISOString(), attempts: Math.max(0, event.attempts - 1) }).eq("id", event.id);

  for (const event of (claimed ?? []) as DomainEvent[]) {
    let recipient = "";
    let activeKey = event.event_type;
    try {
      if (isOwnerInquiry(event) || event.event_type === 'owner.inquiry_backlog') {
        const template = templates.get(event.event_type);
        if (!template?.is_active) { await finish(event.id, 'skipped', 'template_off'); counts.skipped++; continue; }
        const routing = ownerRecipients(ownerSettings);
        recipient = routing.to;
        let vars: TemplateVars;
        let replyTo: string | undefined;
        let ctaPath = '/admin';
        if (isOwnerInquiry(event)) {
          const { data: inquiry, error } = await db.from(event.entity_type).select('*').eq('id', event.entity_id).maybeSingle();
          if (error) throw new Error('Inquiry could not be read');
          if (!inquiry || ['spam', 'test'].includes(inquiry.status)) { await finish(event.id, 'skipped', 'inquiry_excluded'); counts.skipped++; continue; }
          const source = event.entity_type === 'leads' ? 'chat' : 'website';
          vars = inquiryVars(inquiry as InquiryRow, source);
          replyTo = inquiryReplyTo(inquiry.email);
          ctaPath = `/admin?inquiry=${encodeURIComponent(`${source}:${event.entity_id}`)}`;
        } else {
          const cutoff = typeof event.payload?.cutoff === 'string' ? event.payload.cutoff : event.created_at;
          const [website, chat] = await Promise.all([
            db.from('contact_submissions').select('*').eq('status', 'new').lte('created_at', cutoff).order('created_at').limit(100),
            db.from('leads').select('*').eq('status', 'new').lte('created_at', cutoff).order('created_at').limit(100),
          ]);
          if (website.error || chat.error) throw new Error('Backlog could not be read');
          const entries = [...(website.data ?? []).map(row => ({ row, source: 'website' as const })), ...(chat.data ?? []).map(row => ({ row, source: 'chat' as const }))].sort((a,b) => a.row.created_at.localeCompare(b.row.created_at));
          vars = { inquiry_count: entries.length, backlog_entries: entries.map(({ row, source }) => {
            const v = inquiryVars(row, source);
            return `${v.client_name} · ${v.inquiry_source} · ${v.submitted_at} ET\nEmail: ${v.recipient_email} · Phone: ${v.client_phone}\n${v.interest}\n${v.inquiry_message}\n${APP_URL}/admin?inquiry=${encodeURIComponent(`${source}:${row.id}`)}`;
          }).join('\n\n') };
        }
        const rendered = renderEmail({ ...template, category: 'essential', sms_body: null, cta_path: ctaPath }, vars);
        const providerId = await sendEmail({ to: routing.to, cc: routing.cc, replyTo, ...rendered, idempotencyKey: event.id });
        const logged = await db.from('message_deliveries').insert({ domain_event_id: event.id, user_id: null, channel: 'email', template_key: event.event_type, recipient, provider: 'resend', provider_message_id: providerId, status: 'sent', category: 'essential', subject: rendered.subject });
        if (logged.error) throw new Error('Owner delivery could not be recorded');
        const completed = await finish(event.id, 'processed');
        if (completed.error) throw new Error('Owner event could not be completed');
        counts.sent++; continue;
      }
      const isIntake = event.entity_type === "client_intake" && ["intake.studio", "intake.received"].includes(event.event_type);
      const intake = isIntake && typeof event.payload?.intake_id === "string"
        ? (await db.from("client_intakes").select("id,user_id,name,email,phone,pdf_path,pdf_ready,created_at").eq("id", event.payload.intake_id).maybeSingle()).data : null;
      if (isIntake && (!intake || !intake.pdf_ready)) { await finish(event.id, "skipped", "intake_unavailable"); counts.skipped++; continue; }
      // Confirmed, registered test accounts exercise storage and access without emailing the real studio.
      if (intake?.user_id) {
        const account = (await db.auth.admin.getUserById(intake.user_id)).data.user;
        if (account?.email_confirmed_at && account.email) {
          const { data: testAccount } = await db.from("test_accounts").select("email").eq("email", account.email.toLowerCase()).maybeSingle();
          if (testAccount) { await finish(event.id, "skipped", "test_intake_no_email"); counts.skipped++; continue; }
        }
      }
      // Public intake receipts and activation invites may not have a member account.
      const invitee = !event.user_id && event.entity_type === "member_import" && typeof event.payload?.import_id === "string"
        ? (await db.from("member_imports").select("email,first_name").eq("id", event.payload.import_id).maybeSingle()).data : null;
      if ((!event.user_id && !invitee && !intake) || !templates.has(event.event_type)) { await finish(event.id, "skipped", "no_template"); counts.skipped++; continue; }
      const [{ data: profile }, { data: prefs }] = event.user_id ? await Promise.all([
        db.from("profiles").select("email,first_name").eq("id", event.user_id).maybeSingle(),
        db.from("communication_preferences").select("email_opt_in,email_marketing,sms_opt_in,sms_phone,unsubscribe_token").eq("user_id", event.user_id).maybeSingle(),
      ]) : [{ data: invitee }, { data: null }];
      recipient = intake ? (event.event_type === "intake.studio" ? "david@drake.fitness" : intake.email) : profile?.email ?? "";
      const context = await buildContext(db, event, profile?.first_name ?? null);
      if ("skip" in context) { await finish(event.id, "skipped", context.skip); counts.skipped++; continue; }
      if (intake) Object.assign(context.vars, { client_name: intake.name, first_name: intake.name.split(" ")[0], recipient_email: intake.email, client_phone: intake.phone, submitted_at: formatStudio(intake.created_at, { dateStyle: "medium", timeStyle: "short" }) });
      activeKey = context.templateKey;
      const template = templates.get(activeKey);
      if (!template || !template.is_active) { await finish(event.id, "skipped", "template_off"); counts.skipped++; continue; }

      // Pre-launch lock: only staff and test accounts receive member messages; website intake receipts and owner copies still go out.
      if (settings?.member_communications_locked !== false && !intake && !(await isLockExempt(db, event.user_id, recipient))) {
        await db.from("message_deliveries").insert({ domain_event_id: event.id, user_id: event.user_id, channel: "email", template_key: activeKey, recipient, provider: "system", status: "suppressed", suppression_reason: "prelaunch_lock", category: template.category });
        await finish(event.id, "processed", "prelaunch_lock");
        counts.suppressed++;
        continue;
      }
      const now = new Date();
      const decision = canSendMessage({ channel: "email", category: template.category, preferences: prefs, smsSendingEnabled: Boolean(settings?.sms_sending_enabled), recipient, now });
      if (!decision.allowed) {
        if (decision.retryAt) { await defer(event, decision.retryAt); counts.deferred++; continue; }
        await db.from("message_deliveries").insert({ domain_event_id: event.id, user_id: event.user_id, channel: "email", template_key: activeKey, recipient, provider: "system", status: "suppressed", suppression_reason: decision.reason, category: template.category });
        await finish(event.id, "processed", decision.reason ?? null);
        counts.suppressed++;
        continue;
      }
      if (template.category === "marketing") {
        const { count } = await db.from("message_deliveries").select("id", { count: "exact", head: true })
          .eq("user_id", event.user_id).eq("channel", "email").eq("category", "marketing").eq("status", "sent").gte("created_at", studioDayStart(now).toISOString());
        if (marketingCapReached(count ?? 0, settings?.marketing_daily_cap ?? 1)) {
          await defer(event, nextQuietHoursEnd(new Date(studioDayStart(now).getTime() + 24 * 3_600_000 + 60_000)));
          counts.deferred++;
          continue;
        }
      }

      const unsubscribeUrl = prefs?.unsubscribe_token ? `${APP_URL}/unsubscribe?token=${prefs.unsubscribe_token}` : null;
      const rendered = renderEmail(template, context.vars, { unsubscribeUrl });
      const headers = template.category !== "essential" && prefs?.unsubscribe_token
        ? { "List-Unsubscribe": `<${supabaseUrl}/functions/v1/email-unsubscribe?token=${prefs.unsubscribe_token}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }
        : undefined;
      let attachments = context.ics ? [{ filename: "drake-fitness-class.ics", content: toBase64(context.ics) }] : undefined;
      if (intake) {
        const pdf = await db.storage.from("client-intakes").download(intake.pdf_path);
        if (pdf.error || !pdf.data) throw new Error("Private intake attachment unavailable");
        const bytes = new Uint8Array(await pdf.data.arrayBuffer());
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += 8192) binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
        attachments = [{ filename: "drake-fitness-intake.pdf", content: btoa(binary) }];
      }
      const providerId = await sendEmail({
        to: recipient, subject: rendered.subject, html: rendered.html, text: rendered.text, headers,
        attachments, cc: intake && event.event_type === "intake.studio" ? ["ddrake311@gmail.com"] : undefined,
        idempotencyKey: event.id,
      });
      await db.from("message_deliveries").insert({ domain_event_id: event.id, user_id: event.user_id, channel: "email", template_key: activeKey, recipient, provider: "resend", provider_message_id: providerId, status: "sent", category: template.category, subject: rendered.subject });
      if (intake) {
        const updated = await db.from("client_intakes").update(event.event_type === "intake.studio" ? { studio_email_sent: true } : { client_email_sent: true }).eq("id", intake.id);
        if (updated.error) throw new Error("Intake delivery status unavailable");
      }
      await finish(event.id, "processed");
      counts.sent++;

      // Text message, only for templates that have one and members who opted in.
      const smsText = renderSms(template, context.vars);
      const smsDecision = smsText ? canSendMessage({ channel: "sms", category: template.category, preferences: prefs, smsSendingEnabled: Boolean(settings?.sms_sending_enabled), recipient: prefs?.sms_phone, now }) : { allowed: false };
      let smsCapped = false;
      if (smsText && smsDecision.allowed && template.category !== "essential") {
        const { count } = await db.from("message_deliveries").select("id", { count: "exact", head: true })
          .eq("user_id", event.user_id).eq("channel", "sms").neq("category", "essential").eq("status", "sent")
          .gte("created_at", new Date(now.getTime() - NON_ESSENTIAL_SMS_WINDOW_DAYS * 86_400_000).toISOString());
        smsCapped = smsFrequencyCapReached(template.category, count ?? 0);
        if (smsCapped) await db.from("message_deliveries").insert({ domain_event_id: event.id, user_id: event.user_id, channel: "sms", template_key: activeKey, recipient: prefs?.sms_phone, provider: "system", status: "suppressed", suppression_reason: "sms_weekly_cap", category: template.category });
      }
      if (smsText && smsDecision.allowed && !smsCapped && settings?.sms_sender_number && prefs?.sms_phone) {
        try {
          const sid = await sendSms(prefs.sms_phone, settings.sms_sender_number, smsText);
          await db.from("message_deliveries").insert({ domain_event_id: event.id, user_id: event.user_id, channel: "sms", template_key: activeKey, recipient: prefs.sms_phone, provider: "twilio", provider_message_id: sid, status: "sent", category: template.category });
        } catch (smsError) {
          await db.from("message_deliveries").insert({ domain_event_id: event.id, user_id: event.user_id, channel: "sms", template_key: activeKey, recipient: prefs.sms_phone, provider: "twilio", status: "failed", error_message: smsError instanceof Error ? smsError.message : "Text failed", category: template.category });
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Delivery failed";
      console.error(`Message ${event.id} (${event.event_type}) failed:`, message);
      await db.from("message_deliveries").insert({ domain_event_id: event.id, user_id: event.user_id, channel: "email", template_key: activeKey, recipient, provider: "resend", status: "failed", error_message: message.slice(0, 500) });
      // Retries back off; after the last attempt the event stays failed and the hourly health check alerts.
      await db.from("domain_events").update({ status: "failed", locked_at: null, last_error: message.slice(0, 500), next_attempt_at: new Date(Date.now() + event.attempts * 10 * 60_000).toISOString() }).eq("id", event.id);
      counts.failed++;
    }
  }
  return json(counts);
});
