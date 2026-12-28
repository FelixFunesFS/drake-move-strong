// David's launch checklist. He opens it from a private link (no sign-in), every tick saves at once,
// a step opens when the one before it is finished, and Margery is emailed when he asks a question or finishes a step. Owner-team accounts create the link and read progress.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { brandedEmail, emailButton } from '../_shared/emailDesign.ts';
import { CHECKLIST_ITEMS, CHECKLIST_PHASES, CHECKLIST_SECTIONS, DAVID_ITEMS, HELP_CONTACT, STUDIO_FACTS, answerSummary, canAnswer, checklistItem, checklistProgress, finishedThrough, itemPhase, phaseStates, resolveAnswer, studioFacts, type ChecklistAnswer, type ChecklistItem } from '../_shared/ownerChecklist.ts';
import { fillTemplate, renderSms, type MessageTemplate } from '../_shared/messageRenderer.ts';
import { saveResponse } from './saveResponse.ts';
import { shortCode } from './shortCode.ts';

const EMAIL_GATEWAY = 'https://connector-gateway.lovable.dev/resend/emails';
const FROM = 'Drake Fitness <members@drake.fitness>';
const PUBLIC_ORIGIN = 'https://www.drake.fitness';
const SLUG = 'launch';
const LINK_DAYS = 90;
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const esc = (v: string) => v.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

// Either the original 64-character key or a short share code; both are matched by their hash only.
const token = z.string().min(8).max(100).regex(/^[A-Za-z0-9]+$/);
const body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('view'), token }),
  z.object({ action: z.literal('save'), token, itemKey: z.string().max(60), done: z.boolean().optional(), choice: z.string().max(120).nullable().optional(), note: z.string().max(2000).nullable().optional() }),
  z.object({ action: z.literal('ask'), token, itemKey: z.string().max(60).optional(), question: z.string().trim().min(3).max(1500) }),
  z.object({ action: z.literal('admin_view') }),
  z.object({ action: z.literal('admin_save'), itemKey: z.string().max(60), done: z.boolean(), note: z.string().max(2000).nullable().optional() }),
  z.object({ action: z.literal('admin_link'), sendTo: z.string().email().max(254).optional() }),
  z.object({ action: z.literal('admin_short_link') }),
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
const answersHtml = (answers: ChecklistAnswer[], items: ChecklistItem[]) => {
  const byKey = new Map(answers.map(a => [a.item_key, a]));
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${items.map(item => `<tr><td style="padding:10px 0;border-top:1px solid #e3e8e8;font-size:14px;line-height:21px"><strong>${esc(item.title)}</strong><br>${esc(answerSummary(item, byKey.get(item.key)))}</td></tr>`).join('')}</table>`;
};
type Db = ReturnType<typeof createClient>;
const SAMPLE = { first_name: 'Sam' };

/** What one reader may see. David gets only the steps that are open; listings carry the facts he confirmed, and each
 * message to approve is read from the saved template, so the preview is exactly what would be sent. */
async function buildView(db: Db, answers: ChecklistAnswer[], reached: number, actor: 'david' | 'team') {
  const phases = phaseStates(answers, reached);
  const visible = CHECKLIST_ITEMS.filter(item => actor === 'team' || canAnswer(item, phases, 'david'));
  const keys = visible.flatMap(item => item.preview ? [item.preview.templateKey] : []);
  const { data: templates } = keys.length ? await db.from('message_templates').select('key,name,category,subject,heading,body,cta_label,cta_path,sms_body').in('key', keys) : { data: [] };
  const byKey = new Map(((templates ?? []) as unknown as MessageTemplate[]).map(t => [t.key, t]));
  const facts = studioFacts(answers);
  const items = visible.map(item => {
    const template = item.preview && byKey.get(item.preview.templateKey);
    return {
      ...item,
      copy: item.facts ? facts : item.copy,
      preview: item.preview && { ...item.preview, sms: template ? renderSms(template, SAMPLE) : null, email: template ? { subject: fillTemplate(template.subject, SAMPLE), heading: fillTemplate(template.heading, SAMPLE), body: fillTemplate(template.body, SAMPLE), cta: template.cta_label ?? null } : undefined },
    };
  });
  return { phases, sections: CHECKLIST_SECTIONS, items, contact: HELP_CONTACT, studio: STUDIO_FACTS, answers, progress: checklistProgress(answers) };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  const input = parsed.data;

  if (input.action === 'admin_view' || input.action === 'admin_save' || input.action === 'admin_link' || input.action === 'admin_resolve' || input.action === 'admin_short_link') {
    const { data: who } = await db.auth.getUser((req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, ''));
    if (!who?.user) return json({ error: 'Sign in again.' }, 401);
    const { data: admin } = await db.rpc('has_role', { _user_id: who.user.id, _role: 'admin' });
    if (!admin) return json({ error: 'Only the owner team can manage this checklist.' }, 403);

    if (input.action === 'admin_resolve') {
      const { error } = await db.from('owner_checklist_questions').update({ resolved_at: input.resolved ? new Date().toISOString() : null }).eq('id', input.questionId);
      if (error) return json({ error: 'That could not be saved.' }, 500);
      return json({ ok: true });
    }
    if (input.action === 'admin_short_link') {
      // An extra short link to the same checklist. The link David already has keeps working, with the same end date.
      const raw = shortCode();
      const { data: updated, error } = await db.from('owner_checklists').update({ short_code_hash: await sha256(raw), updated_at: new Date().toISOString() }).eq('slug', SLUG).select('id').maybeSingle();
      if (error) { console.error('owner checklist short link', error.message); return json({ error: 'The short link could not be created.' }, 500); }
      if (!updated) return json({ error: 'Create David’s link first.' }, 400);
      return json({ link: `${PUBLIC_ORIGIN}/c/${raw}` });
    }
    if (input.action === 'admin_link') {
      const raw = shortCode();
      const link = `${PUBLIC_ORIGIN}/c/${raw}`;
      const now = new Date().toISOString();
      // A new link replaces the old one; saved answers stay with the checklist.
      const { error } = await db.from('owner_checklists').upsert({ slug: SLUG, token_hash: await sha256(raw), short_code_hash: null, token_expires_at: new Date(Date.now() + LINK_DAYS * 864e5).toISOString(), link_created_at: now, link_sent_at: null, recipient_email: input.sendTo ?? null, created_by: who.user.id, updated_at: now }, { onConflict: 'slug' });
      if (error) { console.error('owner checklist link', error.message); return json({ error: 'The link could not be created.' }, 500); }
      let sent = false;
      if (input.sendTo) {
        sent = await send(input.sendTo, 'Your Drake Fitness launch checklist', brandedEmail({
          title: 'Your launch checklist', preheader: 'Three short steps. Tick things off as you go; everything saves.', heading: 'A short list, and then we can launch', kind: 'system', eyebrow: 'Launch checklist',
          contentHtml: `<p style="margin:0 0 16px">These are the last things only you can do, in three short steps: confirm your hours, policies and listings; approve the messages a new person gets after their first class; then try it in the studio.</p><p style="margin:0 0 8px">You only see one step at a time, and the next opens when you finish. Your progress saves, so you can stop and come back.</p>${emailButton('Open my checklist', link, 'promotion')}<p style="margin:16px 0 0;font-size:13px;color:#5f6b6d">This link is private to you and works for ${LINK_DAYS} days. Questions? Reply to this email or use the question box on any item.</p>`,
        }), HELP_CONTACT.email);
        if (sent) await db.from('owner_checklists').update({ link_sent_at: new Date().toISOString() }).eq('slug', SLUG);
      }
      return json({ link, sent, emailFailed: Boolean(input.sendTo) && !sent });
    }
    const { data: list } = await db.from('owner_checklists').select('id,recipient_email,link_created_at,link_sent_at,token_expires_at,last_opened_at,completed_at,notified_phase').eq('slug', SLUG).maybeSingle();
    if (!list) {
      if (input.action === 'admin_save') return json({ error: 'Create David’s link first.' }, 400);
      return json({ ...(await buildView(db, [], 0, 'team')), checklist: null, questions: [] });
    }
    if (input.action === 'admin_save') {
      const item = checklistItem(input.itemKey);
      if (!item || !canAnswer(item, [], 'team')) return json({ error: 'Only the owner team’s own items can be ticked here.' }, 400);
      const resolved = resolveAnswer(item, input);
      if (!resolved.ok) return json({ error: resolved.error }, 400);
      const { error } = await db.from('owner_checklist_answers').upsert({ checklist_id: list.id, item_key: item.key, ...resolved.value, updated_at: new Date().toISOString() }, { onConflict: 'checklist_id,item_key' });
      if (error) return json({ error: 'That did not save. Please try again.' }, 500);
    }
    const [{ data: answers }, { data: questions }] = await Promise.all([
      db.from('owner_checklist_answers').select('item_key,done,choice,note,updated_at').eq('checklist_id', list.id),
      db.from('owner_checklist_questions').select('id,item_key,question,resolved_at,created_at').eq('checklist_id', list.id).order('created_at', { ascending: false }).limit(100),
    ]);
    const { id: _id, notified_phase, ...meta } = list;
    return json({ ...(await buildView(db, (answers ?? []) as ChecklistAnswer[], notified_phase ?? 0, 'team')), checklist: meta, questions: questions ?? [] });
  }

  // Private-link actions (David, no sign-in).
  const tokenHash = await sha256(input.token);
  const { data: list } = await db.from('owner_checklists').select('id,token_expires_at,completed_at,notified_phase').or(`token_hash.eq.${tokenHash},short_code_hash.eq.${tokenHash}`).limit(1).maybeSingle();
  if (!list || (list.token_expires_at && new Date(list.token_expires_at) < new Date())) return json({ error: 'This link has expired or was replaced.' }, 404);
  const reached: number = list.notified_phase ?? 0;
  const loadAnswers = async () => ((await db.from('owner_checklist_answers').select('item_key,done,choice,note,updated_at').eq('checklist_id', list.id)).data ?? []) as ChecklistAnswer[];

  if (input.action === 'view') {
    const [answers, { data: questions }] = await Promise.all([
      loadAnswers(),
      db.from('owner_checklist_questions').select('id,item_key,question,resolved_at,created_at').eq('checklist_id', list.id).order('created_at', { ascending: false }).limit(50),
      db.from('owner_checklists').update({ last_opened_at: new Date().toISOString() }).eq('id', list.id),
    ]);
    return json({ ...(await buildView(db, answers, reached, 'david')), questions: questions ?? [] });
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
  // The step must be open on the server too, so a saved link cannot answer ahead.
  if (!canAnswer(item, phaseStates(await loadAnswers(), reached), 'david')) return json({ error: 'That step is not open yet. Finish the current step first.' }, 409);
  const resolved = resolveAnswer(item, input);
  if (!resolved.ok) return json({ error: resolved.error }, 400);
  const now = new Date().toISOString();
  const { error } = await db.from('owner_checklist_answers').upsert({ checklist_id: list.id, item_key: item.key, ...resolved.value, updated_at: now }, { onConflict: 'checklist_id,item_key' });
  if (error) { console.error('owner checklist save', error.message); return json({ error: 'That did not save. Please try again.' }, 500); }
  const answers = await loadAnswers();
  const through = finishedThrough(phaseStates(answers, reached));
  const complete = through === CHECKLIST_PHASES.length;
  await db.from('owner_checklists').update({ completed_at: complete ? (list.completed_at ?? now) : null, updated_at: now }).eq('id', list.id);
  let opened = reached;
  if (through > reached) {
    // Claim this step's one notice atomically, so two quick saves cannot both email.
    const { data: claimed } = await db.from('owner_checklists').update({ notified_phase: through, ...(complete ? { completion_notified_at: now } : {}) }).eq('id', list.id).lt('notified_phase', through).select('id');
    opened = through;
    if (claimed?.length) {
      const finished = CHECKLIST_PHASES.filter(p => p.id > reached && p.id <= through);
      const next = CHECKLIST_PHASES.find(p => p.id === through + 1);
      const title = complete ? 'David finished the launch checklist' : `David finished step ${through}: ${finished[finished.length - 1].name}`;
      const ok = await send(HELP_CONTACT.email, title, brandedEmail({
        title, preheader: next ? `Step ${next.id} (${next.name}) is now open for him.` : 'All three steps are done.', heading: complete ? 'David finished everything on his list' : `Step ${through} of ${CHECKLIST_PHASES.length} is done`, kind: 'system', eyebrow: 'Launch checklist',
        contentHtml: `<p style="margin:0 0 16px">${next ? `He has finished ${esc(finished.map(p => p.name).join(' and '))}. Step ${next.id}, ${esc(next.name)}, is now open on his checklist.` : 'All three steps are complete.'} His answers:</p>${answersHtml(answers, DAVID_ITEMS.filter(i => finished.some(p => p.id === itemPhase(i))))}${through === 1 ? '<p style="margin:16px 0 0;font-size:14px">Your follow-through (Google, Facebook and the website) is waiting on the status page, with his confirmed hours ready to copy.</p>' : ''}${emailButton('Open the status page', `${PUBLIC_ORIGIN}/admin/status`, 'system')}`,
      }), STUDIO_FACTS.email);
      // If the notice failed, release the claim; the step stays open for David because the earlier step is still complete.
      if (!ok) await db.from('owner_checklists').update({ notified_phase: reached, completion_notified_at: null }).eq('id', list.id).eq('notified_phase', through);
    }
  }
  const { data: questions } = await db.from('owner_checklist_questions').select('id,item_key,question,resolved_at,created_at').eq('checklist_id', list.id).order('created_at', { ascending: false }).limit(50);
  return json(saveResponse({ ...(await buildView(db, answers, opened, 'david')), questions: questions ?? [] }, { item_key: item.key, ...resolved.value, updated_at: now }));
});
