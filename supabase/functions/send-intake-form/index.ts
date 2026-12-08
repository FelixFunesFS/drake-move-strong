import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { validateIntakeAnswers } from '../_shared/intakeValidation.ts';
import { normalizeUsMobile } from '../_shared/intakeSchema.ts';

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const schema = z.object({
  submissionId: z.string().uuid(), answers: z.unknown(),
  pdfBase64: z.string().min(20).max(12000000).regex(/^[A-Za-z0-9+/]+=*$/),
  website: z.string().max(500).optional(),
});
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const size = Number(req.headers.get('content-length'));
  if (size > 14000000) return json({ error: 'Form attachment is too large.' }, 400);
  const body = await req.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return json({ error: 'Please complete the intake and include its signed PDF.' }, 400);
  if (parsed.data.website) return json({ success: true, saved: true });
  let answers;
  try { answers = validateIntakeAnswers(parsed.data.answers); }
  catch (error) { return json({ error: error instanceof Error ? error.message : 'Invalid intake.' }, 400); }
  let bytes: Uint8Array;
  try {
    const decoded = atob(parsed.data.pdfBase64);
    if (!decoded.startsWith('%PDF-')) return json({ error: 'Invalid PDF attachment.' }, 400);
    bytes = Uint8Array.from(decoded, char => char.charCodeAt(0));
  } catch { return json({ error: 'Invalid PDF attachment.' }, 400); }
  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !service) return json({ error: 'Intake service is unavailable.' }, 503);
  const db = createClient(url, service);
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  const identity = token ? (await db.auth.getUser(token)).data.user : null;
  const hashBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(answers)));
  const hash = Array.from(new Uint8Array(hashBytes), byte => byte.toString(16).padStart(2, '0')).join('');
  try {
    const { data: id, error } = await db.rpc('save_client_intake_internal', {
      _id: parsed.data.submissionId, _name: String(answers.name).trim(), _email: String(answers.email).trim(),
      _phone: String(answers.cell).trim(), _answers: answers, _hash: hash, _verified_user: identity?.id ?? null,
    });
    if (error) {
      if (error.message.includes('Too many')) return json({ error: 'Several forms have already been sent. Please call the studio before submitting again.' }, 429);
      if (error.message.includes('conflict')) return json({ error: 'This form was already saved. Refresh before submitting a different form.' }, 409);
      throw error;
    }
    const { data: intake, error: readError } = await db.from('client_intakes').select('pdf_path,pdf_ready,studio_email_sent,client_email_sent').eq('id', id).single();
    if (readError) throw readError;
    if (!intake.pdf_ready) {
      const uploaded = await db.storage.from('client-intakes').upload(intake.pdf_path, bytes, { contentType: 'application/pdf', upsert: true });
      if (uploaded.error) throw uploaded.error;
      const ready = await db.from('client_intakes').update({ pdf_ready: true }).eq('id', id);
      if (ready.error) throw ready.error;
    }
    // A signed-in client's explicit class-text choice also enables the existing member preference.
    if (identity && answers.smsClassConsent === 'Yes') {
      const smsPhone = normalizeUsMobile(answers.cell);
      const consent = await db.from('communication_preferences').upsert({
        user_id: identity.id, sms_opt_in: true, sms_phone: smsPhone, consent_version: 'drake-sms-v1',
      }, { onConflict: 'user_id' });
      if (consent.error) throw consent.error;
    }
    // The existing outbox owns all sends and retries. No health answers enter its payload.
    await fetch(`${url}/functions/v1/process-messaging-outbox`, {
      method: 'POST', headers: { Authorization: `Bearer ${service}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'process' }),
      signal: AbortSignal.timeout(15000),
    }).catch(() => undefined);
    const { data: delivery } = await db.from('client_intakes').select('studio_email_sent,client_email_sent').eq('id', id).single();
    return json({ success: true, saved: true, studioCopySent: Boolean(delivery?.studio_email_sent), clientCopySent: Boolean(delivery?.client_email_sent) });
  } catch {
    // Do not expose provider responses, health data or database details.
    console.error('Intake persistence failed');
    return json({ error: 'We could not save the full form. Please retry or download your copy.' }, 500);
  }
});
