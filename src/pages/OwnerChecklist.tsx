import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, ExternalLink, Mail, MessageCircleQuestion, Phone, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { HELP_CONTACT, OTHER, type ChecklistAnswer, type ChecklistItem } from '../../supabase/functions/_shared/ownerChecklist';

interface ChecklistView {
  sections: { name: string; intro: string }[];
  items: ChecklistItem[];
  contact: { name: string; email: string; phone?: string; phoneDisplay?: string };
  answers: ChecklistAnswer[];
  questions: { id: string; item_key: string | null; question: string; resolved_at: string | null; created_at: string }[];
  progress: { done: number; total: number; complete: boolean };
}
type SaveInput = { itemKey: string; done?: boolean; choice?: string | null; note?: string | null };

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('owner-checklist', { body });
  if (error || data?.error) throw new Error(typeof data?.error === 'string' ? data.error : 'That did not go through. Please try again.');
  return data as T;
}

/** David's private launch checklist, opened from a link (no sign-in). Every change saves at once. */
export default function OwnerChecklist() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const client = useQueryClient();
  const key = ['owner-checklist', token];
  const query = useQuery({ queryKey: key, enabled: token.length >= 30, retry: false, queryFn: () => call<ChecklistView>({ action: 'view', token }) });
  const save = useMutation({
    mutationFn: (input: SaveInput) => call<{ answer: ChecklistAnswer; progress: ChecklistView['progress'] }>({ action: 'save', token, ...input }),
    onSuccess: res => client.setQueryData<ChecklistView>(key, old => old && { ...old, progress: res.progress, answers: [...old.answers.filter(a => a.item_key !== res.answer.item_key), res.answer] }),
    onError: (error: Error) => toast.error(error.message),
  });
  const data = query.data;
  const pct = data ? Math.round((data.progress.done / data.progress.total) * 100) : 0;

  return <main className="min-h-dvh bg-background text-foreground">
    <SEO title="Launch checklist | Drake Fitness" description="Private launch checklist for the Drake Fitness owner." noindex />
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <p className="font-hero text-sm uppercase tracking-wide text-muted-foreground">Drake Fitness · For David</p>
      <h1 className="mt-2 font-hero text-4xl uppercase leading-none sm:text-5xl">Launch checklist</h1>
      {query.isLoading ? <p role="status" className="mt-8 text-muted-foreground">Opening your checklist…</p>
        : !data ? <div className="mt-8 rounded-lg border border-border bg-card p-6 text-card-foreground"><h2 className="font-heading text-xl">This link no longer works</h2><p className="mt-2 text-muted-foreground">It may have been replaced by a newer one. Email <a className="underline" href="mailto:envision@mkqconsulting.com">envision@mkqconsulting.com</a> and Margery will send a fresh link. Nothing you saved is lost.</p></div>
        : <>
          <p className="mt-3 text-muted-foreground">The last few things only you can do. Each one opens the right page and tells you what to change. Tick it when it’s done — everything saves by itself, so you can stop and come back.</p>
          <div className="sticky top-0 z-10 -mx-4 mt-6 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <p className="font-medium" aria-live="polite">{data.progress.complete ? 'All done — thank you' : `${data.progress.done} of ${data.progress.total} done`}</p>
              <p className="text-muted-foreground" role="status">{save.isPending ? 'Saving…' : save.isSuccess ? 'Saved' : ''}</p>
            </div>
            <Progress value={pct} className="mt-2 h-2" aria-label="Checklist progress" />
          </div>
          {data.progress.complete && <div className="mt-6 rounded-lg border border-primary bg-card p-5 text-card-foreground"><h2 className="font-heading text-xl">That’s everything</h2><p className="mt-1 text-muted-foreground">{data.contact.name} has been told and will take it from here. You can still change any answer below.</p></div>}
          {data.sections.map(section => {
            const items = data.items.filter(item => item.section === section.name);
            if (!items.length) return null;
            return <section key={section.name} className="mt-10">
              <h2 className="font-hero text-2xl uppercase">{section.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{section.intro}</p>
              <ul className="mt-4 divide-y divide-border rounded-lg border border-border bg-card text-card-foreground">
                {items.map(item => <ItemRow key={item.key} item={item} token={token} contactName={data.contact.name} answer={data.answers.find(a => a.item_key === item.key)} saving={save.isPending && save.variables?.itemKey === item.key} onSave={input => save.mutate({ itemKey: item.key, ...input })} asked={data.questions.filter(q => q.item_key === item.key).length} onAsked={() => client.invalidateQueries({ queryKey: key })} />)}
              </ul>
            </section>;
          })}
          <section className="mt-10 rounded-lg border border-border bg-card p-5 text-card-foreground">
            <h2 className="font-heading text-lg">Stuck, or something looks wrong?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Use “Ask a question” on any item, or call, text or email {data.contact.name} directly. She is told the moment you ask.</p>
            <p className="mt-2 text-sm text-muted-foreground">{data.contact.phoneDisplay ?? HELP_CONTACT.phoneDisplay}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild variant="outline" className="min-h-11"><a href={`tel:${data.contact.phone ?? HELP_CONTACT.phone}`}><Phone className="h-4 w-4" />Call {data.contact.name}</a></Button>
              <Button asChild variant="outline" className="min-h-11"><a href={`sms:${data.contact.phone ?? HELP_CONTACT.phone}`}><MessageSquare className="h-4 w-4" />Text {data.contact.name}</a></Button>
              <Button asChild variant="outline" className="min-h-11"><a href={`mailto:${data.contact.email}?subject=Drake%20Fitness%20launch%20checklist`}><Mail className="h-4 w-4" />Email {data.contact.name}</a></Button>
            </div>
            {data.questions.length > 0 && <div className="mt-5 border-t border-border pt-4">
              <h3 className="text-sm font-medium">Questions you’ve sent</h3>
              <ul className="mt-2 space-y-2 text-sm text-muted-foreground">{data.questions.map(q => <li key={q.id} className="break-words">“{q.question}” <span className="whitespace-nowrap">— {q.resolved_at ? 'answered' : 'sent'}</span></li>)}</ul>
            </div>}
          </section>
        </>}
    </div>
  </main>;
}

function ItemRow({ item, answer, token, contactName, saving, onSave, asked, onAsked }: { item: ChecklistItem; answer?: ChecklistAnswer; token: string; contactName: string; saving: boolean; onSave: (input: Omit<SaveInput, 'itemKey'>) => void; asked: number; onAsked: () => void }) {
  const done = answer?.done ?? false;
  const [note, setNote] = useState(answer?.note ?? '');
  const [asking, setAsking] = useState(false);
  const [question, setQuestion] = useState('');
  const ask = useMutation({
    mutationFn: () => call<{ ok: true }>({ action: 'ask', token, itemKey: item.key, question }),
    onSuccess: () => { setQuestion(''); setAsking(false); onAsked(); toast.success(`Sent to ${contactName}. She’ll reply by email.`); },
    onError: (error: Error) => toast.error(error.message),
  });
  const saveNote = () => { if ((answer?.note ?? '') !== note.trim()) onSave({ done: answer?.done, choice: answer?.choice ?? null, note }); };
  const id = `item-${item.key}`;
  return <li className="p-4 sm:p-5">
    <div className="flex gap-3">
      {item.kind === 'task'
        ? <button type="button" role="checkbox" aria-checked={done} aria-labelledby={`${id}-title`} disabled={saving} onClick={() => onSave({ done: !done, note: answer?.note ?? null })} className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className={cn('flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors', done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/60')}>{done && <Check className="h-4 w-4" strokeWidth={3} />}</span>
        </button>
        : <span aria-hidden className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2', done ? 'border-primary bg-primary text-primary-foreground' : 'border-dashed border-muted-foreground/60')}>{done && <Check className="h-4 w-4" strokeWidth={3} />}</span>}
      <div className="min-w-0 flex-1">
        <h3 id={`${id}-title`} className={cn('font-heading text-base font-semibold leading-snug', done && item.kind === 'task' && 'text-muted-foreground line-through')}>{item.title}<span className="sr-only">{done ? ' (done)' : ' (to do)'}</span></h3>
        <p className="mt-1 text-sm text-muted-foreground">{item.why}</p>

        {item.kind === 'task' && !done && <>
          {item.link && <Button asChild className="mt-3 min-h-11 w-full sm:w-auto"><a href={item.link.url} target="_blank" rel="noopener noreferrer">{item.link.label}<ExternalLink className="h-4 w-4" /><span className="sr-only"> (opens in a new tab)</span></a></Button>}
          {item.steps && <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm marker:text-muted-foreground">{item.steps.map(step => <li key={step}>{step}</li>)}</ol>}
          {item.copy && <dl className="mt-3 space-y-2">{item.copy.map(c => <div key={c.label} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-1.5">
            <div className="min-w-0"><dt className="text-xs text-muted-foreground">{c.label}</dt><dd className="break-words text-sm font-medium">{c.value}</dd></div>
            <Button type="button" variant="ghost" size="sm" className="min-h-11 shrink-0" onClick={() => navigator.clipboard.writeText(c.value).then(() => toast.success(`${c.label} copied`), () => toast.error('Could not copy — press and hold the text instead.'))}><Copy className="h-4 w-4" />Copy<span className="sr-only"> {c.label}</span></Button>
          </div>)}</dl>}
        </>}

        {item.kind === 'choice' && <>
          <RadioGroup className="mt-3 gap-0" aria-labelledby={`${id}-title`} value={answer?.choice ?? ''} onValueChange={choice => onSave({ choice, note: choice === OTHER ? note : null })}>
            {item.options!.map((option, i) => <Label key={option} htmlFor={`${id}-o${i}`} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-normal"><RadioGroupItem id={`${id}-o${i}`} value={option} />{option}</Label>)}
          </RadioGroup>
          {answer?.choice === OTHER && <div className="mt-2 space-y-1.5"><Label htmlFor={`${id}-note`}>What should it be?</Label><Textarea id={`${id}-note`} rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} onBlur={saveNote} /></div>}
        </>}

        {item.kind === 'text' && <div className="mt-3 space-y-1.5"><Label htmlFor={`${id}-note`}>{item.prompt}</Label><Textarea id={`${id}-note`} rows={4} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} onBlur={saveNote} /></div>}

        {asking ? <div className="mt-3 space-y-2 rounded-md border border-border p-3">
          <Label htmlFor={`${id}-q`}>Your question for {contactName}</Label>
          <Textarea id={`${id}-q`} rows={3} maxLength={1500} value={question} onChange={e => setQuestion(e.target.value)} autoFocus />
          <div className="flex flex-wrap gap-2"><Button className="min-h-11" loading={ask.isPending} loadingText="Sending…" disabled={question.trim().length < 3} onClick={() => ask.mutate()}>Send question</Button><Button variant="ghost" className="min-h-11" onClick={() => setAsking(false)}>Cancel</Button></div>
        </div>
          : <button type="button" onClick={() => setAsking(true)} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><MessageCircleQuestion className="h-4 w-4" />Ask a question{asked > 0 && ` (${asked} sent)`}</button>}
      </div>
    </div>
  </li>;
}
