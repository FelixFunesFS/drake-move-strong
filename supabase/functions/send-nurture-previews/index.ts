import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { NURTURE_EMAILS, renderNurtureEmail } from '../_shared/nurtureEmails.ts';

const GATEWAY_URL = 'https://connector-gateway.lovable.dev/resend/emails';
const schema = z.object({ to: z.string().email().optional(), sequence: z.enum(['welcome', 'new-lead', 'newlead', 'win-back', 'winback']).optional() });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const lovableKey = Deno.env.get('LOVABLE_API_KEY');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!url || !service || !lovableKey || !resendKey) return json({ error: 'Email service unavailable' }, 500);
  const db = createClient(url, service);
  const { data, error } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''));
  if (error || !data.user) return json({ error: 'Sign in to preview emails' }, 401);
  const { data: admin } = await db.rpc('has_role', { _user_id: data.user.id, _role: 'admin' });
  if (!admin) return json({ error: 'Owner access required' }, 403);
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: 'Enter a valid preview email and sequence' }, 400);
  const to = parsed.data.to ?? 'envision@mkqconsulting.com';
  const sequence = parsed.data.sequence ? /win/.test(parsed.data.sequence) ? 'win-back' : 'new-lead' : null;
  const emails = NURTURE_EMAILS.filter(email => !sequence || email.sequence === sequence);
  const results: { subject: string; sequence: string; status: string }[] = [];
  for (const email of emails) {
    try {
      const response = await fetch(GATEWAY_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lovableKey}`, 'X-Connection-Api-Key': resendKey },
        body: JSON.stringify({ from: 'Drake Fitness <members@drake.fitness>', reply_to: 'ddrake311@gmail.com', to: [to], subject: `[Preview · ${email.sequence} · ${email.dayLabel}] ${email.subject}`, html: renderNurtureEmail(email), text: email.paragraphs.join('\n\n') }),
      });
      if (!response.ok) { console.error(`Preview failed [${response.status}]: ${await response.text()}`); results.push({ subject: email.subject, sequence: email.sequence, status: 'failed' }); }
      else { await response.body?.cancel(); results.push({ subject: email.subject, sequence: email.sequence, status: 'sent' }); }
    } catch (error) { console.error('Preview send failed', error); results.push({ subject: email.subject, sequence: email.sequence, status: 'failed' }); }
    // The existing provider accepts two requests per second.
    await new Promise(resolve => setTimeout(resolve, 600));
  }
  const sent = results.filter(result => result.status === 'sent').length;
  return json({ sent, failed: results.length - sent, total: results.length, recipients: [to], results });
});
