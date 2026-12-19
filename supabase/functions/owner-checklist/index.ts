// David's launch checklist. He opens it from a private link (no sign-in), every tick saves at once,
// and Margery is emailed when he asks a question or finishes. Owner-team accounts create the link and read progress.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { brandedEmail, emailButton } from '../_shared/emailDesign.ts';
import { CHECKLIST_ITEMS, CHECKLIST_SECTIONS, HELP_CONTACT, STUDIO_FACTS, answerSummary, checklistItem, checklistProgress, resolveAnswer, type ChecklistAnswer } from '../_shared/ownerChecklist.ts';

const EMAIL_GATEWAY = 'https://connector-gateway.lovable.dev/resend/emails';
const FROM = 'Drake Fitness <members@drake.fitness>';
const PUBLIC_ORIGIN = 'https://www.drake.fitness';
const SLUG = 'launch';
const LINK_DAYS = 90;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const token = z.string().min(30).max(100);
const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('view'), token }),
  z.object({ action: z.literal('save'), token, itemKey: z.string().max(60), done: z.boolean().optional(), choice: z.string().max(120).nullable().optional(), note: z.string().max(2000).nullable().optional() }),
  z.object({ action: z.literal('ask'), token, itemKey: z.string().max(60).optional(), question: z.string().trim().min(3).max(1500) }),
  z.object({ action: z.literal('admin_view') }),
  z.object({ action: z.literal('admin_link'), sendTo: z.string().email().max(254).optional() }),
  z.object({ action: z.literal('admin_resolve'), questionId: z.string().uuid(), resolved: z.boolean() }),
]);

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}
async function send(to: string, subject: string, html: string, replyTo: string) {
  const res = await fetch(EMAIL_GATEWAY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('LOVABLE_API_KEY')}`, 'X-Connection-Api-Key': Deno.env.get('RESEND_API_KEY') ?? '' },
    body: JSON.stringify({ from: FROM, reply_to: replyTo, to: [to], subject, html }),
  });
  if (!res.ok) { console.error('owner checklist email failed', res.status, await res.text()); return false; }
  await res.body?.cancel(); return true;
}
const answersHtml = (answers: ChecklistAnswer[]) => {
  const byKey = new Map(answers.map(a => [a.item_key, a]));
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${CHECKLIST_ITEMS.map(item => `<tr><td style="padding:10px 0;border-top:1px solid #e3e8e8;font-size:14px;line-height:21px"><strong>${esc(item.title)}</strong><br>${esc(answerSummary(item, byKey.get(item.key)))}</td></tr>`).join('')}</table>`;
};

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const input = parsed.data;
  const definition = { sections: CHECKLIST_SECTIONS, items: CHECKLIST_ITEMS, contact: HELP_CONTACT, studio: STUDIO_FACTS };

  if (input.action === 'admin_view' || input.action === 'admin_link' || input.action === 'admin_resolve') {
    const { data: who } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''));
    if (!who?.user) return json({ error: 'Sign in again.' }, 401);
    const { data: admin } = await db.rpc('has_role', { _user_id: who.user.id, _role: 'admin' });
    if (!admin) return json({ error: 'Only the owner team can manage this checklist.' }, 403);

    if (input.action === 'admin_resolve') {
      const { error } = await db.from('owner_checklist_questions').update({ resolved_at: input.resolved ? new Date().toISOString() : null }).eq('id', input.questionId);
      if (error) return json({ error: 'That could not be saved.' }, 500);
      return json({ ok: true });
    }
    if (input.action === 'admin_link') {
      const raw = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join('');
      const link = `${PUBLIC_ORIGIN}/owner-checklist?token=${raw}`;
      const now = new Date().toISOString();
      // A new link replaces the old one; saved answers stay with the checklist.
      const { error } = await db.from('owner_checklists').upsert({ slug: SLUG, token_hash: await sha256(raw), token_expires_at: new Date(Date.now() + LINK_DAYS * 864e5).toISOString(), link_created_at: now, link_sent_at: null, recipient_email: input.sendTo ?? null, created_by: who.user.id, updated_at: now }, { onConflict: 'slug' });
      if (error) { console.error('owner checklist link', error.message); return json({ error: 'The link could not be created.' }, 500); }
      let sent = false;
      if (input.sendTo) {
        sent = await send(input.sendTo, 'Your Drake Fitness launch checklist', brandedEmail({
          title: 'Your launch checklist', preheader: `${CHECKLIST_ITEMS.length} short items. Tick them off as you go; everything saves.`, heading: 'A short list, and then we can launch', kind: 'system', eyebrow: 'Launch checklist',
          contentHtml: `<p style="margin:0 0 16px">These are the last things only you can do: update four listings with the new address, send one Stripe invitation, and confirm a few decisions.</p><p style="margin:0 0 8px">Each item has a button that opens the right page and tells you what to change. Tick it when it is done — your progress saves, so you can stop and come back.</p>${emailButton('Open my checklist', link, 'promotion')}<p style="margin:16px 0 0;font-size:13px;color:#5f6b6d">This link is private to you and works for ${LINK_DAYS} days. Questions? Reply to this email or use the question box on any item.</p>`,
        }), HELP_CONTACT.email);
        if (sent) await db.from('owner_checklists').update({ link_sent_at: new Date().toISOString() }).eq('slug', SLUG);
      }
      return json({ link, sent, emailFailed: Boolean(input.sendTo) && !sent });
    }
    const { data: list } = await db.from('owner_checklists').select('id,recipient_email,link_created_at,link_sent_at,token_expires_at,last_opened_at,completed_at').eq('slug', SLUG).maybeSingle();
    if (!list) return json({ ...definition, checklist: null, answers: [], questions: [], progress: checklistProgress([]) });
    const [{ data: answers }, { data: questions }] = await Promise.all([
      db.from('owner_checklist_answers').select('item_key,done,choice,note,updated_at').eq('checklist_id', list.id),
      db.from('owner_checklist_questions').select('id,item_key,question,resolved_at,created_at').eq('checklist_id', list.id).order('created_at', { ascending: false }).limit(100),
    ]);
    const { id: _id, ...meta } = list;
    return json({ ...definition, checklist: meta, answers: answers ?? [], questions: questions ?? [], progress: checklistProgress(answers ?? []) });
  }

  // Private-link actions (David, no sign-in).
  const { data: list } = await db.from('owner_checklists').select('id,token_expires_at,completed_at,completion_notified_at').eq('token_hash', await sha256(input.token)).maybeSingle();
  if (!list || (list.token_expires_at && new Date(list.token_expires_at) < new Date())) return json({ error: 'This link has expired or was replaced.' }, 404);
  const loadAnswers = async () => ((await db.from('owner_checklist_answers').select('item_key,done,choice,note,updated_at').eq('checklist_id', list.id)).data ?? []) as ChecklistAnswer[];

  if (input.action === 'view') {
    const [answers, { data: questions }] = await Promise.all([
      loadAnswers(),
      db.from('owner_checklist_questions').select('id,item_key,question,resolved_at,created_at').eq('checklist_id', list.id).order('created_at', { ascending: false }).limit(50),
      db.from('owner_checklists').update({ last_opened_at: new Date().toISOString() }).eq('id', list.id),
    ]);
    return json({ ...definition, answers, questions: questions ?? [], progress: checklistProgress(answers) });
  }

  if (input.action === 'ask') {
    const since = new Date(Date.now() - 864e5).toISOString();
    const { count } = await db.from('owner_checklist_questions').select('id', { count: 'exact', head: true }).eq('checklist_id', list.id).gte('created_at', since);
    if ((count ?? 0) >= 20) return json({ error: `That is a lot of questions for one day — please email ${HELP_CONTACT.email} directly.` }, 429);
    const item = input.itemKey ? checklistItem(input.itemKey) : undefined;
    if (input.itemKey && !item) return json({ error: 'Unknown item.' }, 400);
    const { error } = await db.from('owner_checklist_questions').insert({ checklist_id: list.id, item_key: item?.key ?? null, question: input.question });
    if (error) return json({ error: 'Your question could not be saved. Please try again.' }, 500);
    const emailed = await send(HELP_CONTACT.email, `David has a question${item ? `: ${item.title}` : ''}`, brandedEmail({
      title: 'Question from David', preheader: input.question.slice(0, 120), heading: 'David asked a question', kind: 'system', eyebrow: 'Launch checklist',
      contentHtml: `${item ? `<p style="margin:0 0 8px;font-size:13px;color:#5f6b6d">About: ${esc(item.title)}</p>` : ''}<p style="margin:0 0 16px;white-space:pre-wrap">${esc(input.question)}</p><p style="margin:0 0 8px;font-size:14px">Reply to this email to answer David directly.</p>${emailButton('Open the status page', `${PUBLIC_ORIGIN}/admin/status`, 'system')}`,
    }), STUDIO_FACTS.email);
    return json({ ok: true, emailed });
  }

  const item = checklistItem(input.itemKey);
  if (!item) return json({ error: 'Unknown item.' }, 400);
  const resolved = resolveAnswer(item, input);
  if (!resolved.ok) return json({ error: resolved.error }, 400);
  const now = new Date().toISOString();
  const { error } = await db.from('owner_checklist_answers').upsert({ checklist_id: list.id, item_key: item.key, ...resolved.value, updated_at: now }, { onConflict: 'checklist_id,item_key' });
  if (error) { console.error('owner checklist save', error.message); return json({ error: 'That did not save. Please try again.' }, 500); }
  const answers = await loadAnswers();
  const progress = checklistProgress(answers);
  await db.from('owner_checklists').update({ completed_at: progress.complete ? (list.completed_at ?? now) : null, updated_at: now }).eq('id', list.id);
  if (progress.complete) {
    // Claim the one completion notice atomically, so two quick saves cannot both email.
    const { data: claimed } = await db.from('owner_checklists').update({ completion_notified_at: now }).eq('id', list.id).is('completion_notified_at', null).select('id');
    if (claimed?.length) {
      const ok = await send(HELP_CONTACT.email, 'David finished the launch checklist', brandedEmail({
        title: 'Launch checklist complete', preheader: `All ${progress.total} items are done.`, heading: 'David finished everything on his list', kind: 'system', eyebrow: 'Launch checklist',
        contentHtml: `<p style="margin:0 0 16px">All ${progress.total} items are ticked. His answers:</p>${answersHtml(answers)}${emailButton('Open the status page', `${PUBLIC_ORIGIN}/admin/status`, 'system')}`,
      }), STUDIO_FACTS.email);
      if (!ok) await db.from('owner_checklists').update({ completion_notified_at: null }).eq('id', list.id);
    }
  }
  return json({ answer: { item_key: item.key, ...resolved.value, updated_at: now }, progress });
});
