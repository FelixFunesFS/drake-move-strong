import type {} from '../_shared/ai-gateway/models.d.ts';
import { streamResponse, GatewayError } from 'npm:@lovable.dev/ai-gateway';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { brandedEmail, emailButton, emailParagraph } from '../_shared/emailDesign.ts';
import { EDITORIAL_SCHEMA, EDITORIAL_INSTRUCTIONS, editorialHtml, type EditorialDraft } from './policy.ts';
const requestSchema = z.object({ topic: z.string().trim().min(8).max(500), notes: z.string().max(5000), style: z.enum(['editorial','personal']), photo: z.enum(['david-coaching-form.jpg','studio-full-view.jpg','group-overhead-press-class.jpg']) });
const draftSchema = z.object({ title: z.string().min(5).max(160), seoTitle: z.string().max(160), excerpt: z.string().min(10).max(600), angle: z.string().max(1000), sections: z.array(z.object({ heading: z.string().max(180), paragraphs: z.array(z.string().max(4000)).min(1).max(8) })).min(2).max(8), newsletter: z.object({ subject: z.string().max(160), preheader: z.string().max(250), heading: z.string().max(180), paragraphs: z.array(z.string().max(3000)).min(1).max(8) }), photoDirection: z.string().max(1500), checks: z.array(z.string().max(500)).max(12) });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const buckets = new Map<string, number[]>();
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  try {
    const auth = req.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Sign in as the owner to generate articles.' }, 401);
    const client = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } });
    const { data: user, error } = await client.auth.getUser();
    if (error || !user.user) return json({ error: 'Your session expired. Sign in again.' }, 401);
    const { data: admin } = await client.rpc('has_role', { _user_id: user.user.id, _role: 'admin' });
    if (!admin) return json({ error: 'Only the owner can generate editorial drafts.' }, 403);
    const parsed = requestSchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: 'Add a topic of at least 8 characters and keep notes under 5,000 characters.' }, 400);
    const recent = (buckets.get(user.user.id) ?? []).filter(t => t > Date.now() - 300000);
    if (recent.length >= 5) return json({ error: 'Please wait a few minutes before generating another edition.' }, 429);
    buckets.set(user.user.id, [...recent, Date.now()]);
    const stream = await streamResponse({ model: 'openai/gpt-6.1-sol', instructions: EDITORIAL_INSTRUCTIONS, input: JSON.stringify(parsed.data), text: { format: { type: 'json_schema', name: 'editorial_edition', strict: true, schema: EDITORIAL_SCHEMA } } });
    let text = '';
    for await (const event of stream) {
      if (event.type === 'response.output_text.delta') text += event.delta;
    }
    const result = draftSchema.safeParse(JSON.parse(text));
    if (!result.success) return json({ error: 'The edition could not be validated. Your topic and notes are preserved.' }, 502);
    const draft: EditorialDraft = result.data;
    const slug = draft.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const articleUrl = `https://www.drake.fitness/insights/${slug}`;
    const photoUrl = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/blog-images/${parsed.data.photo}`;
    const newsletterHtml = brandedEmail({ title: draft.newsletter.subject, preheader: draft.newsletter.preheader, heading: draft.newsletter.heading, kind: parsed.data.style, eyebrow: 'From the studio', ...(parsed.data.style === 'editorial' ? { image: { url: photoUrl, alt: 'Training at Drake Fitness' } } : {}), contentHtml: draft.newsletter.paragraphs.map(emailParagraph).join('') + emailButton('Read the full article', articleUrl, 'personal'), footerHtml: 'Draft — add your mailing provider’s unsubscribe link before sending.' });
    return json({ draft, slug, articleHtml: editorialHtml(draft), newsletterHtml });
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error('editorial gateway', error.code, error.ids);
      return json({ error: error.httpStatus === 402 ? 'AI credits are unavailable. Add credits before generating again.' : 'Generation could not finish. Your notes are preserved; no article was published or email sent.' }, error.httpStatus === 429 ? 429 : error.httpStatus === 402 ? 402 : 502);
    }
    return json({ error: 'The edition could not be created. No article was published or email sent.' }, 500);
  }
});
