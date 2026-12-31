import type {} from '../_shared/ai-gateway/models.d.ts';
import { streamResponse, generateImage, GatewayError } from 'npm:@lovable.dev/ai-gateway';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { brandedEmail, emailButton } from '../_shared/emailDesign.ts';
import { EDITORIAL_ANGLES, EDITORIAL_FEATURES, EDITORIAL_SCHEMA, EDITORIAL_WRITER, EDITORIAL_EDITOR, EDITORIAL_REVISER, voiceIssues, keepEvidence, keepChartData, editorialHtml, editorialNewsletterHtml, finalizeEditorialDraft, normalizeEditorialPayload, parseEditorialJson, type EditorialDraft, type EditorialVisual } from './policy.ts';
import { studioContext } from './context.ts';
import { pitchRequest, writePitches } from './pitch.ts';

const httpsOrEmpty = z.string().max(2000).refine(value => !value || value.startsWith('https://'));
const draftSchema = z.object({
  title: z.string().min(5).max(160), seoTitle: z.string().max(160), excerpt: z.string().min(10).max(600), angle: z.string().max(1000),
  quickTakeaways: z.array(z.string().max(200)).max(2).optional(),
  sections: z.array(z.object({ heading: z.string().max(180), paragraphs: z.array(z.string().max(4000)).min(1).max(8) })).min(1).max(8),
  newsletter: z.object({ subject: z.string().max(160), preheader: z.string().max(250), heading: z.string().max(180), paragraphs: z.array(z.string().max(3000)).min(1).max(8) }),
  floorFact: z.object({ text: z.string().max(1200), source: z.string().max(500), sourceUrl: httpsOrEmpty }),
  research: z.object({ title: z.string().max(300), finding: z.string().max(1600), citation: z.string().max(700), sourceUrl: httpsOrEmpty, takeaway: z.string().max(1000), note: z.string().max(200).optional() }),
  infographic: z.object({
    kind: z.enum(['none', 'comparison', 'sequence', 'bars']), title: z.string().max(300), caption: z.string().max(1000), source: z.string().max(500),
    items: z.array(z.object({ label: z.string().max(240), detail: z.string().max(800), value: z.number().min(-1).max(100000000), valueLabel: z.string().max(100) })).max(8),
  }),
  checklist: z.array(z.string().max(500)).max(6), mailbag: z.string().max(1000), nextUp: z.string().max(300).optional(), photoDirection: z.string().max(1500), checks: z.array(z.string().max(500)).max(12),
});
const requestSchema = z.object({
  action: z.enum(['draft', 'image', 'revise']).optional(),
  topic: z.string().trim().min(8).max(500), notes: z.string().max(5000),
  style: z.enum(['editorial', 'personal']), photo: z.enum(['david-coaching-form.jpg', 'studio-full-view.jpg', 'group-overhead-press-class.jpg']),
  angle: z.enum(EDITORIAL_ANGLES).optional(), features: z.array(z.enum(EDITORIAL_FEATURES)).max(5).optional(),
  visualKind: z.enum(['kettlebell', 'nutrition', 'recovery', 'custom']).optional(), visualPrompt: z.string().max(1000).optional(),
  draft: draftSchema.optional(), note: z.string().trim().min(3).max(1000).optional(), nextTopic: z.string().max(500).optional(), publishOn: z.string().date().optional(),
  pitch: z.object({ title: z.string().max(120), subject: z.string().max(90), hook: z.string().max(500) }).optional(),
  visual: z.object({ url: httpsOrEmpty, alt: z.string().max(1000), caption: z.string().max(1000) }).nullish(),
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
/** Season and studio news should match the day people read it, not the day it is written. */
const readingDate = (publishOn?: string) => publishOn ? new Date(`${publishOn}T12:00:00Z`) : new Date();
const buckets = new Map<string, number[]>();
function renderEdition(draft: EditorialDraft, style: 'editorial' | 'personal', photo: string, visual?: EditorialVisual) {
  const slug = draft.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const articleUrl = `https://www.drake.fitness/insights/${slug}`;
  const photoUrl = `${Deno.env.get('SUPABASE_URL')}/storage/v1/object/public/blog-images/${photo}`;
  const contentHtml = editorialNewsletterHtml(draft, visual) + emailButton('Read the full article', articleUrl, 'personal') + emailButton('Pick your next class', 'https://www.drake.fitness/schedule', 'personal');
  const newsletterHtml = brandedEmail({
    title: draft.newsletter.subject, preheader: draft.newsletter.preheader, heading: draft.newsletter.heading, kind: style, eyebrow: 'From the studio',
    ...(style === 'editorial' ? { image: { url: photoUrl, alt: 'Training at Drake Fitness' } } : {}), contentHtml,
    footerHtml: 'Draft — add your mailing provider’s unsubscribe link before sending.',
  });
  return { draft, slug, visual: visual ?? null, articleHtml: editorialHtml(draft, visual), newsletterHtml };
}
/** One structured writing step. Returns null when the model's package is unusable. */
async function compose(instructions: string, input: unknown, search: boolean): Promise<EditorialDraft | null> {
  const stream = await streamResponse({
    model: 'openai/gpt-6.1-sol', instructions, input: JSON.stringify(input),
    ...(search ? { tools: [{ type: 'web_search_preview' as const }] } : {}),
    text: { format: { type: 'json_schema', name: 'editorial_edition', strict: true, schema: EDITORIAL_SCHEMA } },
  });
  let text = '';
  for await (const event of stream) if (event.type === 'response.output_text.delta') text += event.delta;
  let payload: unknown;
  try { payload = parseEditorialJson(text); } catch { console.error('editorial response JSON parse failed', JSON.stringify({ responseLength: text.length })); return null; }
  const normalized = normalizeEditorialPayload(payload);
  if (normalized.repairs.length) console.warn('editorial response normalized', JSON.stringify({ repairs: normalized.repairs }));
  const result = draftSchema.safeParse(normalized.draft);
  if (!result.success) { console.error('editorial response validation failed', JSON.stringify({ issues: result.error.issues.map(issue => ({ path: issue.path.join('.'), code: issue.code })) })); return null; }
  return result.data as EditorialDraft;
}
function visualDirection(kind: 'kettlebell' | 'nutrition' | 'recovery' | 'custom') {
  if (kind === 'kettlebell') return 'A tactile close-up of real cast-iron kettlebells, chalk texture and natural side light; physically accurate handles and proportions.';
  if (kind === 'nutrition') return 'A realistic whole-food training-fuel still life with colorful produce, a simple protein source and water; appetizing, unfussy and naturally lit.';
  if (kind === 'recovery') return 'A restrained recovery still life with a mobility ball, rolled towel, water and a notebook; realistic materials and calm natural window light.';
  return 'A topic-specific realistic editorial still life using physically plausible objects and materials.';
}
Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  try {
    const auth = req.headers.get('Authorization');
    if (!auth?.startsWith('Bearer ')) return json({ error: 'Sign in as the owner to generate articles.' }, 401);
    // The weekly editorial-approval job calls in with the service key; everyone else must be an owner.
    const internal = auth === `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`;
    let user: { user: { id: string } | null } = { user: internal ? { id: 'weekly-editorial' } : null };
    if (!internal) {
      const client = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_ANON_KEY') ?? '', { global: { headers: { Authorization: auth } } });
      const { data, error } = await client.auth.getUser();
      if (error || !data.user) return json({ error: 'Your session expired. Sign in again.' }, 401);
      const { data: admin } = await client.rpc('has_role', { _user_id: data.user.id, _role: 'admin' });
      if (!admin) return json({ error: 'Only the owner can generate editorial drafts and images.' }, 403);
      user = data;
    }
    const raw = await req.json();
    if (raw?.action === 'pitch') {
      if (!internal) return json({ error: 'Ideas are requested from the approval queue.' }, 403);
      const ask = pitchRequest.safeParse(raw);
      if (!ask.success) return json({ error: 'The idea request was incomplete.' }, 400);
      const service = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
      const result = await writePitches(ask.data, await studioContext(service, readingDate(ask.data.publishOn)));
      return result ? json(result) : json({ error: 'The ideas came back incomplete. Please try again.' }, 502);
    }
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success) return json({ error: 'Check the topic, notes, visual direction and edition fields, then try again.' }, 400);
    const action = parsed.data.action ?? 'draft';
    if (action === 'image' && (!parsed.data.draft || !parsed.data.visualKind)) return json({ error: 'Create an edition and choose a visual direction first.' }, 400);
    if (action === 'image' && parsed.data.visualKind === 'custom' && (parsed.data.visualPrompt?.trim().length ?? 0) < 8) return json({ error: 'Describe the custom still life in at least 8 characters.' }, 400);
    const recent = (buckets.get(user.user.id) ?? []).filter(t => t > Date.now() - 300000);
    if (recent.length >= 5) return json({ error: 'Please wait a few minutes before generating again.' }, 429);
    buckets.set(user.user.id, [...recent, Date.now()]);
    const angle = parsed.data.angle ?? 'educational';
    const features = parsed.data.features ?? [...EDITORIAL_FEATURES];

    if (action === 'image' && parsed.data.draft && parsed.data.visualKind) {
      const prompt = `Create an original realistic editorial still-life photograph for a boutique strength and longevity article about: ${parsed.data.topic.trim()}.\nSubject direction: ${visualDirection(parsed.data.visualKind)}\nAdditional art direction: ${parsed.data.visualPrompt?.trim() || 'None.'}\nWide landscape composition with layered foreground and background, natural imperfections, restrained deep teal and warm brass accents where physically plausible, editorial magazine lighting, no flat vector look. Do not depict Drake Fitness or claim this is its actual studio. Absolutely no people, faces, hands, body parts, fake gym members, logos, lettering, labels, watermarks, charts or embedded text.`;
      const image = await generateImage({ model: 'openai/gpt-image-2.5-sunburst', prompt, size: '1536x1024', quality: 'medium', output_format: 'webp', n: 1 });
      const encoded = image.data?.[0]?.b64_json;
      if (!encoded) return json({ error: 'The image service returned no usable image. Your written edition is unchanged.' }, 502);
      const bytes = Uint8Array.from(atob(encoded), character => character.charCodeAt(0));
      const service = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
      const path = `editorial/${user.user.id}/${crypto.randomUUID()}.webp`;
      const { error: uploadError } = await service.storage.from('blog-images').upload(path, bytes, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
      if (uploadError) { console.error('editorial image upload', uploadError.message); return json({ error: 'The image was created but could not be saved. Your written edition is unchanged.' }, 500); }
      const { data: publicUrl } = service.storage.from('blog-images').getPublicUrl(path);
      const alt = parsed.data.visualKind === 'nutrition' ? 'Whole foods and water arranged as an editorial nutrition still life' : parsed.data.visualKind === 'recovery' ? 'Mobility and recovery tools arranged in natural window light' : parsed.data.visualKind === 'kettlebell' ? 'Cast-iron kettlebells in a realistic editorial still life' : `Editorial still life for ${parsed.data.topic.trim()}`;
      const visual = { url: publicUrl.publicUrl, alt, caption: `Visual study for “${parsed.data.topic.trim()}”` };
      return json(renderEdition(parsed.data.draft, parsed.data.style, parsed.data.photo, visual));
    }

    const { topic, notes, style, photo, note, visual, pitch, nextTopic = '', draft: saved } = parsed.data;
    const incomplete = 'The edition response was incomplete. Please try again; your topic, notes and previous edition are preserved.';
    const started = Date.now();
    const service = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
    const context = await studioContext(service, readingDate(parsed.data.publishOn), saved?.title);
    const brief = { topic, notes, angle, features, style, photo, nextTopic, pitch, studioContext: context };
    const search = features.includes('research') || features.includes('fact');
    // A next-up line is a promise, so it exists only when a next topic is actually planned.
    const finish = (draft: EditorialDraft) => finalizeEditorialDraft(nextTopic ? draft : { ...draft, nextUp: '' });

    if (action === 'revise') {
      if (!saved || !note) return json({ error: 'Add a note about what should change.' }, 400);
      const revised = await compose(EDITORIAL_REVISER, { reviewerNote: note, edition: saved, detectedIssues: voiceIssues(saved as EditorialDraft), brief }, search);
      if (!revised) return json({ error: incomplete }, 502);
      return json(renderEdition(finish(keepChartData(saved as EditorialDraft, revised)), style, photo, visual ?? undefined));
    }

    const first = await compose(EDITORIAL_WRITER, brief, search);
    if (!first) return json({ error: incomplete }, 502);
    let final = first;
    // The request itself is limited to about 150 seconds, so a slow first draft goes out without the second read.
    if (Date.now() - started < 80_000) {
      try {
        const edited = await compose(EDITORIAL_EDITOR, { draft: first, detectedIssues: voiceIssues(first), brief }, false);
        if (edited) final = keepEvidence(first, edited);
      } catch (error) { console.error('editorial editing pass skipped', error instanceof GatewayError ? error.code : 'unknown'); }
    }
    const remaining = voiceIssues(final);
    if (remaining.length) console.warn('editorial voice issues remaining', JSON.stringify(remaining));
    return json(renderEdition(finish(final), style, photo));
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error('editorial gateway', error.code, error.ids);
      return json({ error: error.httpStatus === 402 ? 'AI credits are unavailable. Add credits before generating again.' : 'Generation could not finish. Your notes and previous edition are preserved; nothing was published or sent.' }, error.httpStatus === 429 ? 429 : error.httpStatus === 402 ? 402 : 502);
    }
    console.error('editorial generation', error instanceof Error ? error.message : 'unknown');
    return json({ error: 'The edition could not be created. Nothing was published or sent.' }, 500);
  }
});
