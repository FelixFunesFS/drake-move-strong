// Two-step editorial approval: internal review → David's one-click sign-off → scheduled Thursday post.
// Weekly cron drafts a fresh edition into the review queue; nothing reaches members from here.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { authenticateCronRequest } from '../_shared/cron-auth.ts';
import { brandedEmail, emailButton } from '../_shared/emailDesign.ts';
import { validatedAppOrigin } from '../_shared/appOrigin.ts';
import { editorialNewsletterHtml, type EditorialDraft, type EditorialVisual } from '../_shared/editorialPolicy.ts';
import { nextPublishDate, weeklyTopic } from './schedule.ts';

const EMAIL_GATEWAY = 'https://connector-gateway.lovable.dev/resend/emails';
const FROM = 'Drake Fitness Editorial <members@drake.fitness>';
const OWNER_EMAIL = 'david@drake.fitness';
const INTERNAL_REVIEWER = 'envision@mkqconsulting.com';
const PUBLIC_ORIGIN = 'https://www.drake.fitness';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('submit'), editionId: z.string().uuid(), reviewerEmail: z.string().email().max(254).optional(), origin: z.string().max(300).optional() }),
  z.object({ action: z.literal('view'), token: z.string().min(30).max(100) }),
  z.object({ action: z.literal('decide'), token: z.string().min(30).max(100), decision: z.enum(['approve', 'changes']), note: z.string().trim().max(1000).optional() }),
  z.object({ action: z.literal('weekly') }),
]);

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
async function send(to: string, subject: string, html: string) {
  const res = await fetch(EMAIL_GATEWAY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('LOVABLE_API_KEY')}`, 'X-Connection-Api-Key': Deno.env.get('RESEND_API_KEY') ?? '' },
    body: JSON.stringify({ from: FROM, to: [to], subject, html }),
  });
  if (!res.ok) { console.error('editorial email failed', res.status, await res.text()); return false; }
  await res.body?.cancel(); return true;
}
const prettyDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL')!, serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const db = createClient(url, serviceKey);
  const raw = await req.json().catch(() => ({}));
  const parsed = body.safeParse(raw);
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const input = parsed.data;

  if (input.action === 'weekly') {
    const authFailure = authenticateCronRequest(req);
    if (authFailure) return authFailure;
    const pick = weeklyTopic(new Date());
    const res = await fetch(`${url}/functions/v1/generate-editorial`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${serviceKey}` },
      body: JSON.stringify({ action: 'draft', topic: pick.topic, notes: '', style: 'editorial', photo: pick.photo, angle: pick.angle }),
    });
    const edition = await res.json().catch(() => null);
    if (!res.ok || !edition?.draft) { console.error('weekly draft failed', res.status, edition?.error); return json({ error: 'Weekly draft failed' }, 502); }
    const { data, error } = await db.from('editorial_editions').insert({ source: 'weekly', topic: pick.topic, title: edition.draft.title, edition: { ...edition, source: { topic: pick.topic, notes: '', style: 'editorial', photo: pick.photo, angle: pick.angle, features: ['fact', 'research', 'infographic', 'checklist', 'mailbag'] } } }).select('id').single();
    if (error) { console.error('weekly insert', error.message); return json({ error: 'Could not save draft' }, 500); }
    await send(INTERNAL_REVIEWER, `Weekly edition ready for review: ${edition.draft.title}`, brandedEmail({
      title: 'Weekly edition ready', preheader: edition.draft.excerpt, heading: 'This week’s edition is ready for your review', kind: 'system', eyebrow: 'Editorial queue',
      contentHtml: `<p style="margin:0 0 16px"><strong>${esc(edition.draft.title)}</strong></p><p style="margin:0 0 16px">${esc(edition.draft.excerpt)}</p>${emailButton('Review in the editorial queue', `${PUBLIC_ORIGIN}/admin/blog`, 'system')}<p style="margin:0;font-size:13px;color:#5f6b6d">Edit, regenerate or send it to David for final approval. Nothing is published until he approves.</p>`,
    }));
    return json({ created: data.id });
  }

  if (input.action === 'submit') {
    const auth = req.headers.get('Authorization') ?? '';
    const { data: who } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
    if (!who?.user) return json({ error: 'Sign in again.' }, 401);
    const { data: admin } = await db.rpc('has_role', { _user_id: who.user.id, _role: 'admin' });
    if (!admin) return json({ error: 'Only the owner team can send editions for approval.' }, 403);
    const { data: row } = await db.from('editorial_editions').select('id,status,title,edition').eq('id', input.editionId).maybeSingle();
    if (!row) return json({ error: 'Edition not found.' }, 404);
    if (row.status === 'approved') return json({ error: 'This edition is already approved.' }, 409);
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
    const to = input.reviewerEmail ?? OWNER_EMAIL;
    const scheduled = nextPublishDate(new Date());
    const origin = (() => { try { return input.origin ? validatedAppOrigin(input.origin) : PUBLIC_ORIGIN; } catch { return PUBLIC_ORIGIN; } })();
    const link = `${origin}/editorial-approval?token=${token}`;
    const ed = row.edition as { draft: EditorialDraft; visual: EditorialVisual | null };
    const html = brandedEmail({
      title: `Approve: ${row.title}`, preheader: `One click to approve this week’s edition for ${prettyDate(scheduled)}.`, heading: 'Ready for your sign-off', kind: 'system', eyebrow: 'Weekly edition · needs approval',
      contentHtml: `<p style="margin:0 0 8px">This week’s article and newsletter are reviewed and ready. Approve it and it goes live on the site <strong>${prettyDate(scheduled)} at 9 AM</strong>.</p>
${emailButton(`Approve for ${prettyDate(scheduled)}`, `${link}&decision=approve`, 'promotion')}
<p style="margin:0 0 24px;font-size:14px"><a href="${esc(`${link}&decision=changes`)}" style="color:#0B4A52">Request changes</a> &nbsp;·&nbsp; <a href="${esc(link)}" style="color:#0B4A52">Open full preview</a></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid #e3e8e8;padding-top:24px"><p style="margin:0 0 6px;font-size:12px;text-transform:uppercase;color:#5f6b6d">Subject line</p><p style="margin:0 0 20px;font-weight:700">${esc(ed.draft.newsletter.subject)}</p>${editorialNewsletterHtml(ed.draft, ed.visual ?? undefined)}</td></tr></table>`,
    });
    if (!(await send(to, `[Approve] ${row.title}`, html))) return json({ error: 'The approval email could not be sent.' }, 502);
    await db.from('editorial_editions').update({ status: 'pending_owner', reviewer_email: to, token_hash: await sha256(token), token_expires_at: new Date(Date.now() + 14 * 864e5).toISOString(), sent_for_approval_at: new Date().toISOString(), scheduled_for: scheduled, owner_note: null }).eq('id', row.id);
    return json({ sent: true, to, scheduledFor: scheduled });
  }

  // Token actions (David, no sign-in). The token is single-use and expires after 14 days.
  const { data: row } = await db.from('editorial_editions').select('id,status,title,edition,scheduled_for,token_expires_at,blog_post_id').eq('token_hash', await sha256(input.token)).maybeSingle();
  if (!row || (row.token_expires_at && new Date(row.token_expires_at) < new Date())) return json({ error: 'This approval link has expired or was already used.' }, 404);
  const ed = row.edition as { draft: EditorialDraft; slug: string; articleHtml: string; newsletterHtml: string; source?: { photo?: string } };
  if (input.action === 'view') return json({ title: row.title, status: row.status, scheduledFor: row.scheduled_for, newsletterHtml: ed.newsletterHtml, subject: ed.draft.newsletter.subject });
  if (row.status !== 'pending_owner') return json({ error: 'This edition was already decided.' }, 409);

  if (input.decision === 'changes') {
    await db.from('editorial_editions').update({ status: 'changes_requested', owner_note: input.note || null, decided_at: new Date().toISOString(), token_hash: null }).eq('id', row.id);
    await send(INTERNAL_REVIEWER, `David requested changes: ${row.title}`, brandedEmail({ title: 'Changes requested', preheader: input.note ?? 'David asked for changes.', heading: 'David requested changes', kind: 'system', eyebrow: 'Editorial queue', contentHtml: `<p style="margin:0 0 16px"><strong>${esc(row.title)}</strong></p><p style="margin:0 0 16px">${esc(input.note || 'No note left.')}</p>${emailButton('Open the editorial queue', `${PUBLIC_ORIGIN}/admin/blog`, 'system')}` }));
    return json({ status: 'changes_requested' });
  }
  const scheduled = row.scheduled_for ?? nextPublishDate(new Date());
  const words = ed.articleHtml.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  let slug = ed.slug;
  const { data: clash } = await db.from('blog_posts').select('id').eq('slug', slug).maybeSingle();
  if (clash) slug = `${slug}-${scheduled}`;
  const { data: post, error } = await db.from('blog_posts').insert({ slug, title: ed.draft.title, seo_title: ed.draft.seoTitle, excerpt: ed.draft.excerpt, content: ed.articleHtml, category: 'Training', author: 'David Drake', published_at: scheduled, read_time: Math.max(1, Math.ceil(words / 220)), thumbnail_url: ed.source?.photo ?? null, is_active: true }).select('id').single();
  if (error) { console.error('approve insert', error.message); return json({ error: 'Approval could not be saved. Try again.' }, 500); }
  await db.from('editorial_editions').update({ status: 'approved', decided_at: new Date().toISOString(), token_hash: null, blog_post_id: post.id, scheduled_for: scheduled, owner_note: input.note || null }).eq('id', row.id);
  await send(INTERNAL_REVIEWER, `Approved for ${prettyDate(scheduled)}: ${row.title}`, brandedEmail({ title: 'Edition approved', preheader: `Goes live ${prettyDate(scheduled)}.`, heading: 'David approved this week’s edition', kind: 'system', eyebrow: 'Editorial queue', contentHtml: `<p style="margin:0 0 16px"><strong>${esc(row.title)}</strong> goes live on the site ${prettyDate(scheduled)} at 9 AM.</p>${input.note ? `<p style="margin:0">Note: ${esc(input.note)}</p>` : ''}` }));
  return json({ status: 'approved', scheduledFor: scheduled });
});
