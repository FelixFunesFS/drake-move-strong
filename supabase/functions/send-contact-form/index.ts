import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";
import { flushOwnerAlerts } from "../_shared/ownerInquiry.ts";
import { classifyInquiry } from "../_shared/inquirySpam.ts";

const ContactSchema = z.object({
  firstName: z.string().trim().min(1).max(120), lastName: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254), phone: z.string().trim().max(40).optional(),
  interest: z.string().trim().max(200).optional(), message: z.string().trim().min(1).max(6000),
  smsInquiryConsent: z.boolean().optional(), smsMarketingConsent: z.boolean().optional(),
  website: z.string().max(500).optional(), elapsedMs: z.number().finite().optional(),
});

const handler = async (req: Request): Promise<Response> => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const body = await req.json();
    if (body?.website) return new Response(JSON.stringify({ success: true, id: "filtered" }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const parsed = ContactSchema.safeParse(body);
    if (!parsed.success) return new Response(JSON.stringify({ error: "Please check your name, email and message." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    const formData = parsed.data;
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !supabaseServiceKey) throw new Error("Contact service unavailable");
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const inquiryConsent = Boolean(formData.phone?.trim()) && formData.smsInquiryConsent === true;
    const marketingConsent = Boolean(formData.phone?.trim()) && formData.smsMarketingConsent === true;
    const consentText = [
      inquiryConsent ? 'Inquiry texts: I agree to receive text messages from Drake Fitness about this inquiry. Consent is not a condition of purchase. Message frequency varies; message and data rates may apply. Reply STOP to cancel or HELP for help.' : null,
      marketingConsent ? 'Marketing texts: I separately agree to receive marketing text messages from Drake Fitness. Consent is not a condition of purchase. Message frequency varies; message and data rates may apply. Reply STOP to cancel or HELP for help.' : null,
    ].filter(Boolean).join('\n') || null;

    // Sales pitches and bots are kept as spam for the owner to review, but never raise an alert.
    const verdict = classifyInquiry({ message: formData.message, email: formData.email, firstName: formData.firstName, lastName: formData.lastName, elapsedMs: formData.elapsedMs });
    if (verdict.spam) console.log("Inquiry quarantined:", verdict.reasons.join(","));

    // Save submission to database
    const { data, error: dbError } = await supabase
      .from("contact_submissions")
      .insert({
        first_name: formData.firstName,
        last_name: formData.lastName,
        email: formData.email,
        phone: formData.phone || null,
        interest: formData.interest || null,
        message: formData.message,
        status: verdict.spam ? "spam" : "new",
        sms_inquiry_consent: inquiryConsent,
        sms_marketing_consent: marketingConsent,
        sms_consent_text: consentText,
        sms_consented_at: consentText ? new Date().toISOString() : null
      })
      .select()
      .single();

    if (dbError) {
      console.error("Database error:", dbError);
      return new Response(
        JSON.stringify({ error: "Failed to save submission" }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // The insert trigger has already queued an idempotent owner event in the same transaction.
    if (!verdict.spam) await flushOwnerAlerts(supabaseUrl, supabaseServiceKey);

    return new Response(
      JSON.stringify({ 
        success: true, 
        id: data.id,
        notificationQueued: true // same reply for quarantined messages, so senders do not retry
      }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );

  } catch (error) {
    console.error("Error processing contact form:", error);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
};

Deno.serve(handler);
