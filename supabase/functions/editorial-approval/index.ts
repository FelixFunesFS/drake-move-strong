// Editorial approval: three emailed ideas → one is chosen and written → internal review → David's sign-off → scheduled Thursday post.
// The Tuesday job runs weekly and skips off weeks, because cron cannot express every other week. Nothing reaches members from here.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { authenticateCronRequest } from '../_shared/cron-auth.ts';
import { brandedEmail, emailButton } from '../_shared/emailDesign.ts';
import { type EditorialDraft, type EditorialVisual } from '../_shared/editorialPolicy.ts';
import { editionSetup, isEditionWeek, nextPublishDate, planNext, planPitches, studioDate } from './schedule.ts';
import { pitchEmailContent, pitchLabel, type Pitch } from './pitches.ts';
import { createPreviewToken, verifyPreviewToken, reviewEmailContent } from './preview.ts';

const EMAIL_GATEWAY = 'https://connector-gateway.lovable.dev/resend/emails';
const FROM = 'Drake Fitness Editorial <members@drake.fitness>';
const OWNER_EMAIL = 'david@drake.fitness';
const INTERNAL_REVIEWER = 'envision@mkqconsulting.com';
const PUBLIC_ORIGIN = 'https://www.drake.fitness';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('submit'), editionId: z.string().uuid(), reviewerEmail: z.string().email().max(254).optional(), origin: z.string().max(300).optional() }),
  z.object({ action: z.literal('view'), token: z.string().min(30).max(100) }),
  z.object({ action: z.literal('decide'), token: z.string().min(30).max(100), decision: z.enum(['approve', 'changes']), note: z.string().trim().max(1000).optional() }),
  z.object({ action: z.literal('preview_email'), editionId: z.string().uuid() }),
  z.object({ action: z.literal('preview'), token: z.string().min(30).max(300) }),
  z.object({ action: z.literal('preview_link'), editionId: z.string().uuid() }),
  z.object({ action: z.literal('revise'), editionId: z.string().uuid(), note: z.string().trim().min(3).max(1000) }),
  z.object({ action: z.literal('restore'), editionId: z.string().uuid() }),
  z.object({ action: z.literal('pitch') }),
  z.object({ action: z.literal('pitch_now') }),
  z.object({ action: z.literal('pitch_link'), roundId: z.string().uuid() }),
  z.object({ action: z.literal('pitches'), token: z.string().min(30).max(300) }),
  z.object({ action: z.literal('pick'), token: z.string().min(30).max(300), choice: z.number().int().min(1).max(3), note: z.string().trim().max(1000).optional() }),
  z.object({ action: z.literal('repitch'), token: z.string().min(30).max(300), note: z.string().trim().max(1000).optional() }),
]);

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };
const WRITE_LIMIT_MS = 6 * 60_000;
const WRITE_FAILED = 'The edition could not be written this time. Your ideas are still here, so please try again.';

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
async function send(to: string, subject: string, html: string) {
  const res = await fetch(EMAIL_GATEWAY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('LOVABLE_API_KEY')}`, 'X-Connection-Api-Key': Deno.env.get('RESEND_API_KEY') ?? '' },
    body: JSON.stringify({ from: FROM, reply_to: 'ddrake311@gmail.com', to: [to], subject, html }),
  });
  if (!res.ok) { console.error('editorial email failed', res.status, await res.text()); return false; }
  await res.body?.cancel(); return true;
}
interface SavedEdition { draft: EditorialDraft; visual?: EditorialVisual | null; slug: string; articleHtml: string; newsletterHtml: string; source?: Record<string, unknown> & { nextTopic?: string }; revisions?: { note: string; at: string }[]; previous?: SavedEdition }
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

  const generate = (payload: unknown) => fetch(`${url}/functions/v1/generate-editorial`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${serviceKey}` }, body: JSON.stringify(payload) });

  const history = async () => {
    const [editions, rounds] = await Promise.all([
      db.from('editorial_editions').select('topic,created_at,nextTopic:edition->source->>nextTopic').order('created_at', { ascending: false }).limit(60),
      db.from('editorial_pitches').select('pitches,created_at').order('created_at', { ascending: false }).limit(30),
    ]);
    if (editions.error || rounds.error) throw new Error(editions.error?.message ?? rounds.error?.message);
    const written = editions.data as unknown as { topic: string; created_at: string; nextTopic: string | null }[];
    const offered = (rounds.data as { pitches: Pitch[]; created_at: string }[]).flatMap(round => round.pitches.map(pitch => ({ topic: pitch.topic, created_at: round.created_at })));
    return { used: written.map(row => row.topic), seen: [...written, ...offered].sort((x, y) => y.created_at.localeCompare(x.created_at)).map(row => row.topic), promised: written.find(row => row.nextTopic)?.nextTopic ?? undefined };
  };
  /** Dates other editions already hold, so approvals stay two weeks apart. */
  const takenDates = async (exceptId?: string) => {
    const since = new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10), today = studioDate(new Date());
    const { data } = await db.from('editorial_editions').select('id,status,scheduled_for').in('status', ['approved', 'pending_owner']).gte('scheduled_for', since);
    return (data ?? []).filter(row => row.id !== exceptId && (row.status === 'approved' || row.scheduled_for >= today)).map(row => row.scheduled_for as string);
  };
  /** Unwritten ideas need at least a day for writing and approval, so tomorrow's slot does not count. */
  const likelyPublishDate = async () => nextPublishDate(new Date(Date.now() + 864e5), await takenDates());
  const pickPath = async (id: string) => `/editorial-approval?pick=${await createPreviewToken(id, serviceKey, Date.now(), 'editorial-pick')}`;
  const roundLimit = async () => {
    const { count } = await db.from('editorial_pitches').select('id', { count: 'exact', head: true }).gte('created_at', new Date(Date.now() - 864e5).toISOString());
    return (count ?? 0) >= 8;
  };
  /** Writes three ideas and saves them as the only open round. Null when nothing usable came back; earlier ideas stay open. */
  const createRound = async (reviewer: string, note?: string) => {
    const { used, seen, promised } = await history();
    const publishOn = await likelyPublishDate();
    const res = await generate({ action: 'pitch', publishOn, ideas: planPitches(new Date(`${publishOn}T12:00:00Z`), used, seen, promised), note });
    const result = await res.json().catch(() => null) as { pitches?: Pitch[]; tasteNote?: string; error?: string } | null;
    if (!res.ok || !result?.pitches) { console.error('pitches failed', res.status, result?.error); return null; }
    const { data, error } = await db.from('editorial_pitches').insert({ pitches: result.pitches, taste_note: result.tasteNote ?? '', reviewer_email: reviewer }).select('id').single();
    if (error) { console.error('pitches insert', error.message); return null; }
    await db.from('editorial_pitches').update({ status: 'expired' }).eq('status', 'open').neq('id', data.id);
    return { id: data.id as string, pitches: result.pitches, tasteNote: result.tasteNote ?? '', path: await pickPath(data.id) };
  };
  const emailRound = (round: { pitches: Pitch[]; tasteNote: string; path: string }, to: string) => send(to, 'Pick the next Drake Fitness edition', brandedEmail({
    title: 'Pick the next edition', preheader: round.pitches.map(pitch => pitch.title).join(' / '), heading: 'Which one would you open?', kind: 'system', eyebrow: 'Next edition · three ideas',
    contentHtml: pitchEmailContent(round.pitches, `${PUBLIC_ORIGIN}${round.path}`, round.tasteNote),
  }));

  if (input.action === 'pitch') {
    const authFailure = authenticateCronRequest(req);
    if (authFailure) return authFailure;
    if (!isEditionWeek(new Date())) return json({ skipped: 'Off week' });
    const round = await createRound(INTERNAL_REVIEWER);
    if (!round) return json({ error: 'Ideas could not be created.' }, 502);
    return await emailRound(round, INTERNAL_REVIEWER) ? json({ created: round.id }) : json({ error: 'Ideas saved, but the email could not be sent.', created: round.id }, 502);
  }

  if (input.action === 'pitches' || input.action === 'pick' || input.action === 'repitch') {
    const roundId = await verifyPreviewToken(input.token, serviceKey, Date.now(), 'editorial-pick');
    if (!roundId) return json({ error: 'This link has expired or is invalid.' }, 404);
    const { data: round } = await db.from('editorial_pitches').select('*').eq('id', roundId).maybeSingle();
    if (!round) return json({ error: 'These ideas are no longer available.' }, 404);
    // A run that died mid-write must not lock the choice.
    const stalled = round.status === 'writing' && Date.now() - Date.parse(round.decided_at) > WRITE_LIMIT_MS;
    if (input.action === 'pitches') {
      const preview = round.edition_id ? `/editorial-approval?preview=${await createPreviewToken(round.edition_id, serviceKey)}&content=article` : null;
      return json({ status: stalled ? 'open' : round.status, pitches: (round.pitches as Pitch[]).map(pitch => ({ label: pitchLabel(pitch), title: pitch.title, subject: pitch.subject, hook: pitch.hook })), pickedIndex: round.picked_index, error: stalled ? WRITE_FAILED : round.last_error, previewPath: preview });
    }
    if (round.status !== 'open' && !stalled) return json({ error: round.status === 'writing' ? 'Your choice is already being written.' : round.status === 'picked' ? 'An idea from this set was already chosen.' : 'Newer ideas have replaced this set. Open the latest email.' }, 409);
    const claim = (values: Record<string, unknown>) => {
      const query = db.from('editorial_pitches').update({ decided_at: new Date().toISOString(), last_error: null, note: input.note || null, ...values }).eq('id', round.id).eq('status', round.status);
      return (round.decided_at ? query.eq('decided_at', round.decided_at) : query.is('decided_at', null)).select('id');
    };
    if (input.action === 'repitch') {
      if (await roundLimit()) return json({ error: 'That is plenty of ideas for one day. Try again tomorrow, or choose one of these.' }, 429);
      const { data: claimed } = await claim({ status: 'passed', picked_index: null });
      if (!claimed?.length) return json({ error: 'This set was just updated. Refresh and try again.' }, 409);
      const next = await createRound(round.reviewer_email, input.note || undefined).catch(error => { console.error('repitch', error instanceof Error ? error.message : 'unknown'); return null; });
      if (!next) {
        await db.from('editorial_pitches').update({ status: 'open', decided_at: null }).eq('id', round.id);
        return json({ error: 'New ideas could not be created. These three are still here.' }, 502);
      }
      return json({ pickPath: next.path });
    }
    const pitch = (round.pitches as Pitch[])[input.choice - 1];
    const { data: claimed } = await claim({ status: 'writing', picked_index: input.choice - 1 });
    if (!claimed?.length) return json({ error: 'This set was just updated. Refresh and try again.' }, 409);
    // Writing takes a couple of minutes, so it continues after this answer; the page follows along and the result is emailed.
    EdgeRuntime.waitUntil((async () => {
      try {
        const { used, seen } = await history();
        const publishOn = await likelyPublishDate();
        const source = { topic: pitch.topic, notes: input.note ?? '', style: 'editorial', ...editionSetup(pitch.angle), nextTopic: planNext(new Date(`${publishOn}T12:00:00Z`), used, seen, pitch.topic), pitch: { title: pitch.title, subject: pitch.subject, hook: pitch.hook } };
        const res = await generate({ action: 'draft', publishOn, ...source });
        const edition = await res.json().catch(() => null) as SavedEdition | null;
        if (!res.ok || !edition?.draft) throw new Error(`draft ${res.status}`);
        const { data: saved, error } = await db.from('editorial_editions').insert({ source: 'picked', topic: pitch.topic, title: edition.draft.title, edition: { ...edition, source } }).select('id').single();
        if (error) throw new Error(error.message);
        await db.from('editorial_pitches').update({ status: 'picked', edition_id: saved.id }).eq('id', round.id);
        const previewUrl = `${PUBLIC_ORIGIN}/editorial-approval?preview=${await createPreviewToken(saved.id, serviceKey)}&content=article`;
        await send(round.reviewer_email, `Your pick is written: ${edition.draft.title}`, brandedEmail({ title: 'Your pick is written', preheader: edition.draft.excerpt, heading: 'Your pick is ready to review', kind: 'system', eyebrow: 'Internal preview · nothing published', contentHtml: reviewEmailContent(edition, previewUrl) }));
      } catch (error) {
        console.error('picked edition failed', error instanceof Error ? error.message : 'unknown');
        await db.from('editorial_pitches').update({ status: 'open', last_error: WRITE_FAILED }).eq('id', round.id).eq('status', 'writing');
      }
    })());
    return json({ status: 'writing' }, 202);
  }

  if (input.action === 'preview') {
    const editionId = await verifyPreviewToken(input.token, serviceKey);
    if (!editionId) return json({ error: 'This preview link has expired or is invalid.' }, 404);
    const { data: row } = await db.from('editorial_editions').select('title,status,edition,scheduled_for').eq('id', editionId).neq('status', 'archived').maybeSingle();
    if (!row) return json({ error: 'Edition not found.' }, 404);
    const ed = row.edition as { draft: EditorialDraft; articleHtml: string; newsletterHtml: string };
    return json({ title: row.title, status: row.status, scheduledFor: row.scheduled_for, subject: ed.draft.newsletter.subject, articleHtml: ed.articleHtml, newsletterHtml: ed.newsletterHtml, excerpt: ed.draft.excerpt, readOnly: true });
  }

  if (input.action === 'pitch_now' || input.action === 'pitch_link' || input.action === 'submit' || input.action === 'preview_email' || input.action === 'preview_link' || input.action === 'revise' || input.action === 'restore') {
    const auth = req.headers.get('Authorization') ?? '';
    const { data: who } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
    if (!who?.user) return json({ error: 'Sign in again.' }, 401);
    const { data: admin } = await db.rpc('has_role', { _user_id: who.user.id, _role: 'admin' });
    if (!admin) return json({ error: 'Only the owner team can send editions for approval.' }, 403);
    if (input.action === 'pitch_link') return json({ pickPath: await pickPath(input.roundId) });
    if (input.action === 'pitch_now') {
      if (await roundLimit()) return json({ error: 'That is plenty of ideas for one day. Try again tomorrow.' }, 429);
      const round = await createRound(INTERNAL_REVIEWER);
      if (!round) return json({ error: 'The ideas could not be created. Please try again.' }, 502);
      return json({ to: INTERNAL_REVIEWER, emailed: await emailRound(round, INTERNAL_REVIEWER), pickPath: round.path });
    }
    const { data: row } = await db.from('editorial_editions').select('id,status,title,topic,source,edition,updated_at').eq('id', input.editionId).maybeSingle();
    if (!row) return json({ error: 'Edition not found.' }, 404);
    if (input.action === 'preview_link') return json({ previewUrl: `${PUBLIC_ORIGIN}/editorial-approval?preview=${await createPreviewToken(row.id, serviceKey)}&content=article` });
    if (input.action === 'revise' || input.action === 'restore') {
      if (row.status === 'approved') return json({ error: 'This edition is already approved. Edit the scheduled post instead.' }, 409);
      const saved = row.edition as SavedEdition;
      let edition: SavedEdition;
      if (input.action === 'restore') {
        if (!saved.previous) return json({ error: 'There is no earlier version to bring back.' }, 409);
        edition = saved.previous;
      } else {
        const source: Record<string, unknown> = { topic: row.topic, notes: '', style: 'editorial', photo: 'studio-full-view.jpg', ...saved.source };
        if (row.source === 'weekly' && !source.nextTopic) {
          // Editions from before topics were planned: the newest one can still introduce what comes next.
          const { data: past } = await db.from('editorial_editions').select('id,topic').order('created_at', { ascending: false }).limit(60);
          if (past?.[0]?.id === row.id) source.nextTopic = planNext(new Date(), past.map(item => item.topic), [], row.topic);
        }
        const res = await generate({ action: 'revise', ...source, draft: saved.draft, visual: saved.visual ?? null, note: input.note });
        const revised = await res.json().catch(() => null);
        if (!res.ok || !revised?.draft) { console.error('revision failed', res.status, revised?.error); return json({ error: revised?.error ?? 'The revision could not be created. The saved edition is unchanged.' }, res.status === 402 || res.status === 429 ? res.status : 502); }
        const { previous: _older, ...previous } = saved;
        edition = { ...revised, source, revisions: [{ note: input.note, at: new Date().toISOString() }, ...(saved.revisions ?? [])].slice(0, 10), previous };
      }
      // David's open link would show different words from the ones he was sent, so changed copy needs a fresh sign-off.
      const { data: updated, error } = await db.from('editorial_editions').update({ edition, title: edition.draft.title, status: 'in_review', token_hash: null, scheduled_for: null, owner_note: null })
        .eq('id', row.id).eq('updated_at', row.updated_at).neq('status', 'approved').select('id');
      if (error) { console.error('revision save', error.message); return json({ error: 'The revision could not be saved. The earlier version is unchanged.' }, 500); }
      if (!updated?.length) return json({ error: 'This edition changed while it was being revised. Refresh and try again.' }, 409);
      return json({ title: edition.draft.title, status: 'in_review' });
    }
    if (input.action === 'preview_email') {
      const previewToken = await createPreviewToken(row.id, serviceKey);
      const previewUrl = `${PUBLIC_ORIGIN}/editorial-approval?preview=${previewToken}&content=article`;
      const ed = row.edition as { draft: EditorialDraft; visual?: EditorialVisual; newsletterHtml: string };
      const html = brandedEmail({ title: `Preview: ${row.title}`, preheader: ed.draft.excerpt, heading: 'Your edition preview', kind: 'system', eyebrow: 'Internal preview · nothing published', contentHtml: reviewEmailContent(ed, previewUrl) });
      if (!(await send(INTERNAL_REVIEWER, `Editorial preview: ${row.title}`, html))) return json({ error: 'The preview email could not be sent.' }, 502);
      return json({ sent: true, to: INTERNAL_REVIEWER, previewUrl });
    }
    if (row.status === 'approved') return json({ error: 'This edition is already approved.' }, 409);
    const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
    const to = input.reviewerEmail ?? OWNER_EMAIL;
    const scheduled = nextPublishDate(new Date(), await takenDates(row.id));
    // Emails always link to the live domain; preview hosts look like phishing to mail filters.
    const link = `${PUBLIC_ORIGIN}/editorial-approval?token=${token}`;
    const ed = row.edition as { draft: EditorialDraft; visual: EditorialVisual | null; newsletterHtml: string };
    const html = brandedEmail({
      title: `Approve: ${row.title}`, preheader: `One click to approve this edition for ${prettyDate(scheduled)}.`, heading: 'Ready for your sign-off', kind: 'system', eyebrow: 'New edition · needs approval',
      contentHtml: `<p style="margin:0 0 8px">The article and newsletter are reviewed and ready. Approve it and it goes live on the site <strong>${prettyDate(scheduled)} at 9 AM</strong>.</p>
${emailButton(`Approve for ${prettyDate(scheduled)}`, `${link}&decision=approve`, 'promotion')}
<p style="margin:0 0 24px;font-size:14px"><a href="${esc(`${link}&decision=changes`)}" style="color:#0B4A52">Request changes</a> &nbsp;·&nbsp; <a href="${esc(`${link}&content=article`)}" style="color:#0B4A52">Preview website article</a></p>
${reviewEmailContent(ed, `${link}&content=article`, false)}`,
    });
    if (!(await send(to, `For your sign-off: ${row.title}`, html))) return json({ error: 'The approval email could not be sent.' }, 502);
    await db.from('editorial_editions').update({ status: 'pending_owner', reviewer_email: to, token_hash: await sha256(token), token_expires_at: new Date(Date.now() + 14 * 864e5).toISOString(), sent_for_approval_at: new Date().toISOString(), scheduled_for: scheduled, owner_note: null }).eq('id', row.id);
    return json({ sent: true, to, scheduledFor: scheduled });
  }

  // Token actions (David, no sign-in). The token is single-use and expires after 14 days.
  const { data: row } = await db.from('editorial_editions').select('id,status,title,edition,scheduled_for,token_expires_at,blog_post_id').eq('token_hash', await sha256(input.token)).maybeSingle();
  if (!row || (row.token_expires_at && new Date(row.token_expires_at) < new Date())) return json({ error: 'This approval link has expired or was already used.' }, 404);
  const ed = row.edition as { draft: EditorialDraft; slug: string; articleHtml: string; newsletterHtml: string; source?: { photo?: string } };
  if (input.action === 'view') return json({ title: row.title, status: row.status, scheduledFor: row.scheduled_for, newsletterHtml: ed.newsletterHtml, articleHtml: ed.articleHtml, excerpt: ed.draft.excerpt, subject: ed.draft.newsletter.subject, readOnly: false });
  if (row.status !== 'pending_owner') return json({ error: 'This edition was already decided.' }, 409);

  if (input.decision === 'changes') {
    await db.from('editorial_editions').update({ status: 'changes_requested', owner_note: input.note || null, decided_at: new Date().toISOString(), token_hash: null }).eq('id', row.id);
    await send(INTERNAL_REVIEWER, `David requested changes: ${row.title}`, brandedEmail({ title: 'Changes requested', preheader: input.note ?? 'David asked for changes.', heading: 'David requested changes', kind: 'system', eyebrow: 'Editorial queue', contentHtml: `<p style="margin:0 0 16px"><strong>${esc(row.title)}</strong></p><p style="margin:0 0 16px">${esc(input.note || 'No note left.')}</p>${emailButton('Open the editorial queue', `${PUBLIC_ORIGIN}/admin/blog`, 'system')}` }));
    return json({ status: 'changes_requested' });
  }
  const scheduled = row.scheduled_for ?? nextPublishDate(new Date(), await takenDates(row.id));
  const words = ed.articleHtml.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  let slug = ed.slug;
  const { data: clash } = await db.from('blog_posts').select('id').eq('slug', slug).maybeSingle();
  if (clash) slug = `${slug}-${scheduled}`;
  const { data: post, error } = await db.from('blog_posts').insert({ slug, title: ed.draft.title, seo_title: ed.draft.seoTitle, excerpt: ed.draft.excerpt, content: ed.articleHtml, category: 'Training', author: 'David Drake', published_at: scheduled, read_time: Math.max(1, Math.ceil(words / 220)), thumbnail_url: ed.source?.photo ?? null, is_active: true }).select('id').single();
  if (error) { console.error('approve insert', error.message); return json({ error: 'Approval could not be saved. Try again.' }, 500); }
  await db.from('editorial_editions').update({ status: 'approved', decided_at: new Date().toISOString(), token_hash: null, blog_post_id: post.id, scheduled_for: scheduled, owner_note: input.note || null }).eq('id', row.id);
  await send(INTERNAL_REVIEWER, `Approved for ${prettyDate(scheduled)}: ${row.title}`, brandedEmail({ title: 'Edition approved', preheader: `Goes live ${prettyDate(scheduled)}.`, heading: 'David approved the edition', kind: 'system', eyebrow: 'Editorial queue', contentHtml: `<p style="margin:0 0 16px"><strong>${esc(row.title)}</strong> goes live on the site ${prettyDate(scheduled)} at 9 AM.</p>${input.note ? `<p style="margin:0">Note: ${esc(input.note)}</p>` : ''}` }));
  return json({ status: 'approved', scheduledFor: scheduled });
});
