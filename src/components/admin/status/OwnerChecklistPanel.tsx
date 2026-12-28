import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, Copy, Link2, Mail, Send } from 'lucide-react';
import { toast } from 'sonner';
import { ReportState } from '@/components/admin/reports/shared';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { supabase } from '@/integrations/supabase/client';
import { STUDIO_FACTS, answerSummary, currentPhase, type ChecklistAnswer, type ChecklistItem, type PhaseState } from '../../../../supabase/functions/_shared/ownerChecklist';

interface AdminView {
  phases: PhaseState[];
  sections: { name: string; phase: number }[];
  items: ChecklistItem[];
  checklist: { recipient_email: string | null; link_created_at: string | null; link_sent_at: string | null; token_expires_at: string | null; last_opened_at: string | null; completed_at: string | null } | null;
  answers: ChecklistAnswer[];
  questions: { id: string; item_key: string | null; question: string; resolved_at: string | null; created_at: string }[];
  progress: { done: number; total: number; complete: boolean };
}
async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('owner-checklist', { body });
  if (error || data?.error) throw new Error(typeof data?.error === 'string' ? data.error : 'That did not go through. Please try again.');
  return data as T;
}
const when = (iso: string | null) => iso ? new Date(iso).toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : null;

/** David's checklist as the owner team sees it: progress, his answers, his questions and the private link. */
export function OwnerChecklistPanel() {
  const client = useQueryClient();
  const key = ['admin-owner-checklist'];
  const query = useQuery({ queryKey: key, queryFn: () => call<AdminView>({ action: 'admin_view' }) });
  const [link, setLink] = useState('');
  const makeLink = useMutation({
    mutationFn: (sendTo?: string) => call<{ link: string; sent: boolean; emailFailed: boolean }>({ action: 'admin_link', sendTo }),
    onSuccess: res => {
      setLink(res.link); client.invalidateQueries({ queryKey: key });
      if (res.emailFailed) toast.error('The link was created but the email did not send. Copy the link below instead.');
      else toast.success(res.sent ? `Emailed to ${STUDIO_FACTS.email}` : 'Link ready to copy');
    },
    onError: (error: Error) => toast.error(error.message),
  });
  const shortLink = useMutation({
    mutationFn: () => call<{ link: string }>({ action: 'admin_short_link' }),
    onSuccess: res => { setLink(res.link); toast.success('Short link ready to copy. His current link still works.'); },
    onError: (error: Error) => toast.error(error.message),
  });
  const resolve = useMutation({
    mutationFn: (input: { questionId: string; resolved: boolean }) => call({ action: 'admin_resolve', ...input }),
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
    onError: (error: Error) => toast.error(error.message),
  });
  const tick = useMutation({
    mutationFn: (input: { itemKey: string; done: boolean }) => call<AdminView>({ action: 'admin_save', ...input }),
    onSuccess: view => client.setQueryData(key, view),
    onError: (error: Error) => toast.error(error.message),
  });
  const confirmReplace = () => !query.data?.checklist?.link_created_at || window.confirm('This replaces the link David already has. His saved answers stay. Continue?');
  const data = query.data;
  const open = data?.questions.filter(q => !q.resolved_at) ?? [];
  const phase = data ? currentPhase(data.phases) : null;
  const mine = data?.items.filter(item => data.sections.find(s => s.name === item.section)?.phase === 0) ?? [];
  const facts = mine.find(item => item.facts)?.copy ?? [];

  return <ReportState query={query}>
    {data && <div className="space-y-5 rounded-xl border bg-card p-4 text-foreground sm:p-6">
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="font-hero text-3xl leading-none">{data.progress.done}<span className="text-lg text-muted-foreground"> of {data.progress.total} done</span></p>
          {data.progress.complete ? <Badge>Complete</Badge> : open.length > 0 ? <Badge variant="destructive">{open.length} open question{open.length > 1 ? 's' : ''}</Badge> : null}
        </div>
        <Progress value={(data.progress.done / data.progress.total) * 100} className="mt-3 h-2" aria-label="David's checklist progress" />
        <ol className="mt-3 grid gap-2 sm:grid-cols-3" aria-label="David's steps">{data.phases.map(p => <li key={p.id} className={`rounded-lg border px-3 py-2 text-sm ${p.id === phase!.id && !p.complete ? 'border-primary' : ''}`}>
          <span className="font-medium">Step {p.id} · {p.name}</span>
          <span className="block text-muted-foreground">{p.complete ? 'Done' : p.unlocked ? `${p.done} of ${p.total} done` : 'Opens after the step before it'}</span>
        </li>)}</ol>
        <p className="mt-3 text-sm text-muted-foreground">
          {!data.checklist?.link_created_at ? 'No link yet. Create one to give David his checklist.'
            : [data.checklist.link_sent_at ? `Emailed to ${data.checklist.recipient_email} ${when(data.checklist.link_sent_at)}` : `Link created ${when(data.checklist.link_created_at)}, not emailed from here`,
              data.checklist.last_opened_at ? `last opened ${when(data.checklist.last_opened_at)}` : 'not opened yet',
              `works until ${when(data.checklist.token_expires_at)}`].join(' · ')}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">You get an email at envision@mkqconsulting.com when he asks a question and each time he finishes a step.</p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="outline" loading={makeLink.isPending && !makeLink.variables} loadingText="Creating…" disabled={makeLink.isPending} onClick={() => confirmReplace() && makeLink.mutate(undefined)}><Link2 className="h-4 w-4" />{data.checklist?.link_created_at ? 'Create a new link' : 'Create his link'}</Button>
        <Button loading={makeLink.isPending && Boolean(makeLink.variables)} loadingText="Sending…" disabled={makeLink.isPending} onClick={() => confirmReplace() && makeLink.mutate(STUDIO_FACTS.email)}><Send className="h-4 w-4" />Email a link to {STUDIO_FACTS.email}</Button>
        {data.checklist?.link_created_at && <Button variant="outline" loading={shortLink.isPending} loadingText="Creating…" disabled={makeLink.isPending} onClick={() => shortLink.mutate()}><Link2 className="h-4 w-4" />Get a short link to share</Button>}
      </div>
      {link && <div className="rounded-lg border border-dashed p-3">
        <p className="text-sm font-medium">David’s private link</p>
        <p className="mt-1 break-all text-sm text-muted-foreground">{link}</p>
        <p className="mt-1 text-xs text-muted-foreground">Shown once, and private: anyone with it can open his checklist, so send it only to David. The key disappears from his address bar once it opens.</p>
        <Button variant="outline" size="sm" className="mt-2" onClick={() => navigator.clipboard.writeText(link).then(() => toast.success('Link copied'), () => toast.error('Could not copy. Select the link text instead.'))}><Copy className="h-4 w-4" />Copy link</Button>
      </div>}

      {open.length > 0 && <div>
        <h3 className="font-heading text-base font-semibold">Questions from David</h3>
        <ul className="mt-2 divide-y rounded-lg border">{open.map(q => <li key={q.id} className="space-y-2 p-3 text-sm">
          <p className="text-xs text-muted-foreground">{data.items.find(i => i.key === q.item_key)?.title ?? 'General'} · {when(q.created_at)}</p>
          <p className="break-words">{q.question}</p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm"><a href={`mailto:${STUDIO_FACTS.email}?subject=${encodeURIComponent('Re: your launch checklist question')}`}><Mail className="h-4 w-4" />Reply by email</a></Button>
            <Button variant="ghost" size="sm" loading={resolve.isPending && resolve.variables?.questionId === q.id} onClick={() => resolve.mutate({ questionId: q.id, resolved: true })}>Mark answered</Button>
          </div>
        </li>)}</ul>
      </div>}

      {mine.length > 0 && <div>
        <h3 className="font-heading text-base font-semibold">Your follow-through</h3>
        <p className="mt-1 text-sm text-muted-foreground">Not shown to David and never holds up his steps. Use the facts he confirmed; hours stay blank until he answers.</p>
        <dl className="mt-2 grid gap-x-4 gap-y-1 rounded-lg border p-3 text-sm sm:grid-cols-2">{facts.map(f => <div key={f.label} className="min-w-0"><dt className="text-xs text-muted-foreground">{f.label}</dt><dd className="break-words font-medium">{f.value || 'Waiting on David'}</dd></div>)}</dl>
        <ul className="mt-2 divide-y rounded-lg border">{mine.map(item => {
          const done = data.answers.find(a => a.item_key === item.key)?.done ?? false;
          const disabled = !data.checklist || (tick.isPending && tick.variables?.itemKey === item.key);
          return <li key={item.key} className="p-3 text-sm">
            <label className="flex min-h-11 cursor-pointer items-start gap-3"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[hsl(var(--primary))]" checked={done} disabled={disabled} onChange={e => tick.mutate({ itemKey: item.key, done: e.target.checked })} /><span className="min-w-0"><span className={done ? 'font-medium text-muted-foreground line-through' : 'font-medium'}>{item.title}</span><span className="block text-muted-foreground">{item.why}</span></span></label>
            {!done && item.link && <Button asChild variant="outline" size="sm" className="ml-8 mt-2"><a href={item.link.url} target="_blank" rel="noopener noreferrer">{item.link.label}</a></Button>}
          </li>;
        })}</ul>
      </div>}

      <Accordion type="multiple">
        <AccordionItem value="answers" className="border-b-0">
          <AccordionTrigger className="py-2 text-left text-sm">See David’s answers</AccordionTrigger>
          <AccordionContent>
            {data.sections.filter(section => section.phase > 0).map(section => <div key={section.name} className="mt-3 first:mt-0">
              <p className="app-kicker">Step {section.phase} · {section.name}</p>
              <ul className="mt-1 divide-y">{data.items.filter(i => i.section === section.name).map(item => {
                const answer = data.answers.find(a => a.item_key === item.key);
                return <li key={item.key} className="flex gap-2 py-2 text-sm">
                  {answer?.done ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-label="Done" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-label="Not done" />}
                  <span className="min-w-0"><span className="font-medium">{item.title}{item.paused ? ' (Paused for end of launch)' : ''}</span><span className="block break-words text-muted-foreground">{answerSummary(item, answer)}</span></span>
                </li>;
              })}</ul>
            </div>)}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>}
  </ReportState>;
}
