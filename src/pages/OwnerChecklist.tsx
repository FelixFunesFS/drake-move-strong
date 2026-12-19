import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, ChevronDown, Clock, Copy, ExternalLink, Lock, Mail, MessageCircleQuestion, Phone, MessageSquare } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { keyFromLocation, storedOwnerKey } from '@/lib/ownerLink';
import { HELP_CONTACT, OTHER, checklistGroups, nextChecklistGroup, currentPhase, resolveAnswer, type ChecklistAnswer, type ChecklistItem, type PhaseState } from '../../supabase/functions/_shared/ownerChecklist';

interface ChecklistView {
  phases: PhaseState[];
  sections: { name: string; phase: number; intro: string }[];
  items: ChecklistItem[];
  contact: { name: string; email: string; phone?: string; phoneDisplay?: string };
  answers: ChecklistAnswer[];
  questions: { id: string; item_key: string | null; question: string; resolved_at: string | null; created_at: string }[];
  progress: { done: number; total: number; complete: boolean };
}
type SaveInput = { itemKey: string; done?: boolean; choice?: string | null; note?: string | null; /** True when this save is itself an Undo, so it offers no further Undo. */ undo?: boolean };
const SAVE_KEY = ['owner-checklist-save'];
const UNDO_MS = 7000;
/** What the Undo notice says about the change that was just saved. */
function savedLabel(item: ChecklistItem, answer: Pick<ChecklistAnswer, 'done' | 'choice' | 'note'>) {
  if (item.kind === 'task') return answer.done ? 'Marked as done' : 'Marked as not done';
  if (item.kind === 'text') return answer.note ? 'Saved your answer' : 'Answer cleared';
  if (!answer.choice) return 'Answer cleared';
  return answer.choice === OTHER ? 'Saved: something else' : `Saved: ${answer.choice}`;
}

/** Align after layout changes, never to the disappearing panel or its last input. */
function alignChecklistHeader(header: HTMLButtonElement, bar: HTMLDivElement | null) {
  const inset = (bar?.getBoundingClientRect().height ?? 0) + 12;
  const top = window.scrollY + header.getBoundingClientRect().top - inset;
  header.focus({ preventScroll: true });
  window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
}

async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('owner-checklist', { body });
  if (error || data?.error) throw new Error(typeof data?.error === 'string' ? data.error : 'That did not go through. Please try again.');
  return data as T;
}

/** David's private launch checklist, opened from a link (no sign-in). Every change saves at once. */
export default function OwnerChecklist() {
  const location = useLocation();
  // The key normally arrives already tucked away on this device with a clean address; the link itself is the fallback.
  const token = keyFromLocation(location.pathname, location.search) || storedOwnerKey();
  const client = useQueryClient();
  const key = ['owner-checklist', token];
  const query = useQuery({ queryKey: key, enabled: token.length >= 8, retry: false, queryFn: () => call<ChecklistView>({ action: 'view', token }) });
  const save = useMutation({
    mutationKey: SAVE_KEY,
    // One change reaches the server at a time, in the order he tapped, so a quick tick-then-untick cannot land backwards.
    scope: { id: 'owner-checklist-save' },
    mutationFn: ({ undo: _undo, ...input }: SaveInput) => call<ChecklistView>({ action: 'save', token, ...input }),
    // Show the change at once; the server reply then confirms it, or the screen goes back if it failed.
    onMutate: async input => {
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<ChecklistView>(key);
      const item = before?.items.find(i => i.key === input.itemKey);
      const previous = before?.answers.find(a => a.item_key === input.itemKey);
      const resolved = item ? resolveAnswer(item, input) : null;
      if (before && item && resolved?.ok) client.setQueryData<ChecklistView>(key, { ...before, answers: [...before.answers.filter(a => a.item_key !== item.key), { item_key: item.key, ...resolved.value }] });
      return { before, item, previous, value: resolved?.ok ? resolved.value : null };
    },
    onSuccess: (view, input, ctx) => {
      // The reply is the whole checklist, so a newly opened step and the hours copied onto listings appear at once.
      // While another change is still saving, its own reply will bring the full picture.
      if (client.isMutating({ mutationKey: SAVE_KEY }) <= 1) client.setQueryData(key, view);
      const opened = view.phases.find(p => p.unlocked && !ctx?.before?.phases.find(b => b.id === p.id)?.unlocked);
      const toastId = `saved-${input.itemKey}`;
      if (input.undo) { toast('Change undone', { id: toastId, duration: 3000 }); return; }
      if (!ctx?.item || !ctx.value) return;
      const previous = ctx.previous;
      toast(opened ? `Step ${opened.id - 1} done. Step ${opened.id} is open: ${opened.name}.` : savedLabel(ctx.item, ctx.value), {
        id: toastId, duration: UNDO_MS,
        action: { label: 'Undo', onClick: () => save.mutate({ itemKey: input.itemKey, done: previous?.done ?? false, choice: previous?.choice ?? null, note: previous?.note ?? null, undo: true }) },
      });
    },
    onError: (error: Error, _input, ctx) => { if (ctx?.before) client.setQueryData(key, ctx.before); toast.error(error.message); },
  });
  const savingNow = useIsMutating({ mutationKey: SAVE_KEY }) > 0;
  const data = query.data;
  const phase = data ? currentPhase(data.phases) : null;
  const progressBar = useRef<HTMLDivElement>(null);
  const phasePanels = useRef<Record<number, HTMLElement | null>>({});
  const previousPhase = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (!phase) return;
    const changed = previousPhase.current !== null && previousPhase.current !== phase.id;
    previousPhase.current = phase.id;
    if (changed) {
      const header = phasePanels.current[phase.id]?.querySelector<HTMLButtonElement>('button[aria-expanded="true"]');
      if (header) alignChecklistHeader(header, progressBar.current);
    }
  }, [phase?.id]);
  const pct = phase ? Math.round((phase.done / phase.total) * 100) : 0;
  const sectionsOf = (phaseId: number) => <FocusedChecklistGroups
    groups={checklistGroups(data!.items, data!.sections, phaseId)} answers={data!.answers} saving={savingNow} progressBar={progressBar}
    renderItem={item => <ItemRow key={item.key} item={item} token={token} contactName={data!.contact.name} answer={data!.answers.find(a => a.item_key === item.key)} saving={save.isPending && save.variables?.itemKey === item.key} onSave={input => save.mutate({ itemKey: item.key, ...input })} asked={data!.questions.filter(q => q.item_key === item.key).length} onAsked={() => client.invalidateQueries({ queryKey: key })} />}
  />;

  return <main className="min-h-dvh bg-background text-foreground" style={{ overflowAnchor: 'none' }}>
    <SEO title="Launch checklist | Drake Fitness" description="Private launch checklist for the Drake Fitness owner." noindex />
    <div className="mx-auto max-w-2xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <p className="font-hero text-sm uppercase tracking-wide text-muted-foreground">Drake Fitness · For David</p>
      <h1 className="mt-2 font-hero text-4xl uppercase leading-none sm:text-5xl">Launch checklist</h1>
      {query.isLoading ? <p role="status" className="mt-8 text-muted-foreground">Opening your checklist…</p>
        : !data ? <div className="mt-8 rounded-lg border border-border bg-card p-6 text-card-foreground"><h2 className="font-heading text-xl">{token ? 'This link no longer works' : 'Open this from your link'}</h2><p className="mt-2 text-muted-foreground">{token ? 'It may have been replaced by a newer one.' : 'This page opens from the private link Margery sent you. Tap that link once on this device and it will remember you.'} Email <a className="underline" href="mailto:envision@mkqconsulting.com">envision@mkqconsulting.com</a> and Margery will send a fresh link. Nothing you saved is lost.</p></div>
        : <>
          <p className="mt-3 text-muted-foreground">One section at a time. Finish it and the next opens. Everything saves automatically. Use Undo after a tap, or Review or change anytime.</p>
          <ol className="mt-6 grid grid-cols-3 gap-2" aria-label="Steps">
            {data.phases.map(p => <li key={p.id} aria-current={p.id === phase!.id ? 'step' : undefined} className={cn('rounded-lg border px-2 py-3 text-center sm:px-3', p.id === phase!.id ? 'border-primary bg-card text-card-foreground' : 'border-border', !p.unlocked && 'text-muted-foreground')}>
              <span className={cn('mx-auto flex h-7 w-7 items-center justify-center rounded-full border-2 text-sm font-semibold', p.complete ? 'border-primary bg-primary text-primary-foreground' : p.unlocked ? 'border-primary' : 'border-muted-foreground/50')}>{p.complete ? <Check className="h-4 w-4" strokeWidth={3} /> : p.unlocked ? p.id : <Lock className="h-3.5 w-3.5" />}</span>
              <span className="mt-1.5 block text-xs font-medium leading-tight sm:text-sm">{p.name}</span>
              <span className="sr-only">{p.complete ? ' (done)' : p.unlocked ? ' (open)' : ' (opens later)'}</span>
            </li>)}
          </ol>
          <div ref={progressBar} className="sticky top-0 z-10 -mx-4 mt-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <p className="font-medium" aria-live="polite">{data.progress.complete ? 'All three steps done. Thank you.' : `Step ${phase!.id} of ${data.phases.length} · ${phase!.done} of ${phase!.total} done`}</p>
              <p className="shrink-0 text-muted-foreground" role="status">{savingNow ? 'Saving…' : save.isSuccess ? 'Saved' : ''}</p>
            </div>
            <Progress value={pct} className="mt-2 h-2" aria-label={`Step ${phase!.id} progress`} />
          </div>
          {data.progress.complete && <div className="mt-6 rounded-lg border border-primary bg-card p-5 text-card-foreground"><h2 className="font-heading text-xl">That’s everything</h2><p className="mt-1 text-muted-foreground">{data.contact.name} has been told and will take it from here. You can still change any answer below.</p></div>}
          {data.phases.map(p => !p.unlocked
            ? <section key={p.id} className="mt-8 rounded-lg border border-dashed border-border p-5 text-muted-foreground">
              <h2 className="flex items-center gap-2 font-hero text-xl uppercase"><Lock className="h-4 w-4 shrink-0" />Step {p.id} · {p.name}</h2>
              <p className="mt-1 text-sm">{p.summary} Opens when step {p.id - 1} is finished.</p>
            </section>
            : p.complete && p.id !== phase!.id
              ? <details key={p.id} className="group mt-8 rounded-lg border border-border p-5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2 font-hero text-xl uppercase"><Check className="h-5 w-5 shrink-0 text-primary" strokeWidth={3} />Step {p.id} · {p.name}</span>
                  <span className="shrink-0 text-sm text-muted-foreground underline underline-offset-4 group-open:hidden">Review or change</span>
                  <span className="hidden shrink-0 text-sm text-muted-foreground underline underline-offset-4 group-open:inline">Hide</span>
                </summary>
                {sectionsOf(p.id)}
              </details>
              : <section key={p.id} ref={el => { phasePanels.current[p.id] = el; }} className="mt-8">
                <h2 className="font-hero text-2xl uppercase">Step {p.id} · {p.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">{p.summary}</p>
                {sectionsOf(p.id)}
              </section>)}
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

/** Only the working group is expanded. Wait for saves before advancing; review never changes completion. */
function FocusedChecklistGroups({ groups, answers, saving, progressBar, renderItem }: {
  groups: ReturnType<typeof checklistGroups>; answers: ChecklistAnswer[]; saving: boolean;
  progressBar: React.RefObject<HTMLDivElement>;
  renderItem: (item: ChecklistItem) => React.ReactNode;
}) {
  const next = nextChecklistGroup(groups, answers);
  const [open, setOpen] = useState<string | null>(next);
  const [lastNext, setLastNext] = useState(next);
  const headers = useRef<Record<string, HTMLButtonElement | null>>({});
  const handoff = useRef<string | null>(null);
  useEffect(() => {
    if (saving || next === lastNext) return;
    // Let the confirmed tick and Undo notice register before moving on.
    // A new save (including Undo) cancels this pending handoff.
    const timer = window.setTimeout(() => {
      handoff.current = next;
      setOpen(next); setLastNext(next);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [next, lastNext, saving]);
  useLayoutEffect(() => {
    if (!open || handoff.current !== open) return;
    const header = headers.current[open];
    if (!header) return;
    handoff.current = null;
    // Measure after both panels change, before paint. Browser clamping and
    // the removed panel's height must not leave the new title above the screen.
    alignChecklistHeader(header, progressBar.current);
  }, [open, progressBar]);
  const doneKeys = new Set(answers.filter(a => a.done).map(a => a.item_key));
  return <div className="mt-4 space-y-3">
    {groups.map(group => {
      const done = group.items.filter(i => doneKeys.has(i.key)).length;
      const complete = done === group.items.length;
      const expanded = open === group.key;
      const panelId = `group-${group.key.replace(/[^a-z0-9]/gi, '-')}`;
      return <section key={group.key} className="rounded-lg border border-border bg-card text-card-foreground">
        <button ref={el => { headers.current[group.key] = el; }} type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => { handoff.current = expanded ? null : group.key; setOpen(expanded ? null : group.key); }} className="flex min-h-14 w-full items-center gap-3 rounded-lg px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {complete ? <Check className="h-5 w-5 shrink-0 text-primary" /> : <span aria-hidden="true" className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-border text-xs">{groups.indexOf(group) + 1}</span>}
          <span className="min-w-0 flex-1"><span className="block font-heading text-base font-semibold">{group.title}</span><span className="block text-xs text-muted-foreground">{complete ? 'Done · Review or change' : `${done} of ${group.items.length} done${group.key === next ? ' · Continue here' : ' · Up next'}`}</span></span>
          <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none', expanded && 'rotate-180')} />
        </button>
        <div id={panelId} hidden={!expanded}>
          <p className="border-t border-border px-4 pt-3 text-sm text-muted-foreground">{group.intro}</p>
          <ul className="divide-y divide-border">{expanded && group.items.map(renderItem)}</ul>
        </div>
      </section>;
    })}
  </div>;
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
  // Keep the box in step with the saved answer, so Undo also puts the words back.
  useEffect(() => { setNote(answer?.note ?? ''); }, [answer?.note]);
  const saveNote = () => { if ((answer?.note ?? '') !== note.trim()) onSave({ done: answer?.done, choice: answer?.choice ?? null, note }); };
  const id = `item-${item.key}`;
  const taskBody = <>
          {item.link && <Button asChild className="mt-3 min-h-11 w-full sm:w-auto"><a href={item.link.url} target="_blank" rel="noopener noreferrer">{item.link.label}<ExternalLink className="h-4 w-4" /><span className="sr-only"> (opens in a new tab)</span></a></Button>}
          {item.steps && <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm marker:text-muted-foreground">{item.steps.map(step => <li key={step}>{step}</li>)}</ol>}
          {item.copy && <dl className="mt-3 space-y-2">{item.copy.map(c => <div key={c.label} className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-1.5">
            <div className="min-w-0"><dt className="text-xs text-muted-foreground">{c.label}</dt>{c.value ? <dd className="break-words text-sm font-medium">{c.value}</dd> : <dd className="text-sm text-muted-foreground">Answer this under “Hours and policies” first</dd>}</div>
            {c.value && <Button type="button" variant="ghost" size="sm" className="min-h-11 shrink-0" onClick={() => navigator.clipboard.writeText(c.value).then(() => toast.success(`${c.label} copied`), () => toast.error('Could not copy — press and hold the text instead.'))}><Copy className="h-4 w-4" />Copy<span className="sr-only"> {c.label}</span></Button>}
          </div>)}</dl>}
        </>;
  return <li className="p-4 sm:p-5">
    <div className="flex gap-3">
      {item.kind === 'task'
        ? <button type="button" role="checkbox" aria-checked={done} aria-labelledby={`${id}-title`} onClick={() => onSave({ done: !done, note: answer?.note ?? null })} className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className={cn('flex h-7 w-7 items-center justify-center rounded-full border-2 transition-colors', done ? 'border-primary bg-primary text-primary-foreground' : 'border-muted-foreground/60')}>{done && <Check className="h-4 w-4" strokeWidth={3} />}</span>
        </button>
        : <span aria-hidden className={cn('mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2', done ? 'border-primary bg-primary text-primary-foreground' : 'border-dashed border-muted-foreground/60')}>{done && <Check className="h-4 w-4" strokeWidth={3} />}</span>}
      <div className="min-w-0 flex-1">
        <h3 id={`${id}-title`} className="font-heading text-base font-semibold leading-snug">{item.title}<span className="sr-only">{done ? ' (done)' : ' (to do)'}</span></h3>
        <p className="mt-1 text-sm text-muted-foreground">{item.why}</p>

        {item.kind === 'task' && (done
          ? <>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1 rounded-full border border-primary px-2.5 py-1 text-xs font-semibold"><Check className="h-3.5 w-3.5" strokeWidth={3} />Done</span>
              <button type="button" onClick={() => onSave({ done: false, note: answer?.note ?? null })} className="inline-flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Mark as not done<span className="sr-only">: {item.title}</span></button>
            </div>
            {(item.link || item.steps || item.copy) && <details className="group/steps">
              <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden"><ChevronDown className="h-4 w-4 transition-transform group-open/steps:rotate-180" />Show the steps again</summary>
              {taskBody}
            </details>}
          </>
          : taskBody)}

        {item.preview && <MessagePreview preview={item.preview} />}

        {item.kind === 'choice' && <>
          <RadioGroup className="mt-3 gap-0" aria-labelledby={`${id}-title`} value={answer?.choice ?? ''} onValueChange={choice => onSave({ choice, note: choice === OTHER ? note : null })}>
            {item.options!.map((option, i) => <Label key={option} htmlFor={`${id}-o${i}`} className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-normal"><RadioGroupItem id={`${id}-o${i}`} value={option} />{option}</Label>)}
          </RadioGroup>
          {answer?.choice && <button type="button" onClick={() => onSave({ choice: null, note: null })} className="flex min-h-11 items-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Clear my answer<span className="sr-only">: {item.title}</span></button>}
          {answer?.choice === OTHER && <div className="mt-2 space-y-1.5"><Label htmlFor={`${id}-note`}>{item.otherPrompt ?? 'What should it be?'}</Label><Textarea id={`${id}-note`} rows={2} maxLength={2000} value={note} onChange={e => setNote(e.target.value)} onBlur={saveNote} /></div>}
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

const linked = (text: string) => text.split(/(https:\/\/\S+)/g).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noopener noreferrer" className="break-all underline underline-offset-2">{part}</a> : part);

/** The saved message exactly as a new person would receive it, filled in with a sample name. */
function MessagePreview({ preview }: { preview: NonNullable<ChecklistItem['preview']> }) {
  return <div className="mt-4 space-y-4">
    <p className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs font-medium"><Clock className="h-3.5 w-3.5" />{preview.when}</p>
    {preview.sms && <figure>
      <figcaption className="text-xs font-medium text-muted-foreground">Text message</figcaption>
      <p className="mt-1.5 max-w-sm rounded-2xl rounded-bl-sm bg-muted px-4 py-3 text-sm leading-relaxed text-foreground">{preview.sms}</p>
    </figure>}
    {preview.email && <figure>
      <figcaption className="text-xs font-medium text-muted-foreground">Email</figcaption>
      <div className="mt-1.5 overflow-hidden rounded-lg border border-border">
        <p className="border-b border-border bg-muted px-4 py-2 text-xs text-foreground"><span className="text-muted-foreground">Subject: </span><span className="font-medium">{preview.email.subject}</span></p>
        <div className="space-y-3 px-4 py-4 text-sm leading-relaxed">
          <p className="font-heading text-lg font-semibold leading-snug">{preview.email.heading}</p>
          {preview.email.body.split(/\n{2,}/).map((block, i) => <p key={i} className="whitespace-pre-line break-words">{linked(block)}</p>)}
          {preview.email.cta && <p><span className="inline-block rounded bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground">{preview.email.cta}</span></p>}
        </div>
      </div>
    </figure>}
    {!preview.sms && !preview.email && <p className="text-sm text-muted-foreground">This message could not be loaded. Ask Margery to check it.</p>}
    <p className="text-xs text-muted-foreground">Shown with the sample name Sam. Nothing is sent when you approve.</p>
  </div>;
}
