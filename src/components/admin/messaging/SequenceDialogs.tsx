import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { billingRequest } from '@/lib/billingClient';
import { MAX_SEQUENCE_EMAILS, contentProblem, delayHours, emptyStep, sequenceProblem, stepProblem, toStepPayload, type StepDraft } from '@/lib/sequenceDraft';
import EmailPreview from './EmailPreview';

const NO_BUTTON = 'none';
const BUTTON_PAGES = [
  { path: '/member/bookings', label: 'Book a class' },
  { path: '/member/billing', label: 'Membership and billing' },
  { path: '/member/dashboard', label: 'Member home' },
  { path: '/member/profile', label: 'Member profile' },
  { path: '/schedule', label: 'Class schedule (public page)' },
  { path: '/pricing', label: 'Pricing (public page)' },
];
const STOP_OPTIONS = [
  { value: 'none', label: 'Send every email' },
  { value: 'paid_member', label: 'Stop once they are a paying member' },
  { value: 'has_booking', label: 'Stop once they have booked a class' },
];
const useRefreshMessaging = () => {
  const queryClient = useQueryClient();
  return () => { for (const key of ['message-sequences', 'message-templates', 'sequence-enrollments']) void queryClient.invalidateQueries({ queryKey: [key] }); };
};

function StepFields({ id, step, onChange }: { id: string; step: StepDraft; onChange: (patch: Partial<StepDraft>) => void }) {
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const render = useMutation({
    mutationFn: () => {
      const { subject, heading, body, cta_label, cta_path } = toStepPayload(step);
      return billingRequest<{ subject: string; html: string }>('process-messaging-outbox', { action: 'preview', draft: { subject, heading, body, cta_label, cta_path, sms_body: null } });
    },
    onSuccess: setPreview,
    onError: (error: Error) => toast.error(error.message),
  });
  const showPreview = () => { const problem = contentProblem(step, 'This email'); if (problem) toast.error(problem); else render.mutate(); };
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor={`${id}-delay`}>Send this email</Label>
        <div className="flex flex-wrap items-center gap-2">
          <Input id={`${id}-delay`} type="number" inputMode="numeric" min={0} value={step.delay} onChange={event => onChange({ delay: event.target.value })} className="w-24" />
          <Select value={step.unit} onValueChange={unit => onChange({ unit: unit as StepDraft['unit'] })}>
            <SelectTrigger className="w-28" aria-label="Hours or days"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="hours">hours</SelectItem><SelectItem value="days">days</SelectItem></SelectContent>
          </Select>
          <span className="text-sm text-muted-foreground">after the member is added</span>
        </div>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-subject`}>Subject line</Label>
        <Input id={`${id}-subject`} value={step.subject} maxLength={200} onChange={event => onChange({ subject: event.target.value })} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-heading`}>Heading inside the email</Label>
        <Input id={`${id}-heading`} value={step.heading} maxLength={120} onChange={event => onChange({ heading: event.target.value })} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-body`}>Message</Label>
        <Textarea id={`${id}-body`} rows={6} value={step.body} maxLength={4000} onChange={event => onChange({ body: event.target.value })} aria-describedby={`${id}-body-hint`} />
        <p id={`${id}-body-hint`} className="text-xs text-muted-foreground">Leave a blank line between paragraphs. Write {'{{first_name}}'} to greet the member by name.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${id}-page`}>Button (optional)</Label>
          <Select value={step.ctaPath || NO_BUTTON} onValueChange={value => onChange(value === NO_BUTTON ? { ctaPath: '', ctaLabel: '' } : { ctaPath: value, ctaLabel: step.ctaLabel || BUTTON_PAGES.find(page => page.path === value)?.label.replace(/ \(.*\)$/, '') || '' })}>
            <SelectTrigger id={`${id}-page`}><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_BUTTON}>No button</SelectItem>
              {BUTTON_PAGES.map(page => <SelectItem key={page.path} value={page.path}>Opens: {page.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {step.ctaPath && (
          <div className="grid gap-2">
            <Label htmlFor={`${id}-label`}>Button text</Label>
            <Input id={`${id}-label`} value={step.ctaLabel} maxLength={60} onChange={event => onChange({ ctaLabel: event.target.value })} />
          </div>
        )}
      </div>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={showPreview} disabled={render.isPending}>
          {render.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}Preview this email
        </Button>
      </div>
      <Dialog open={Boolean(preview)} onOpenChange={open => { if (!open) setPreview(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Email preview</DialogTitle>
            <DialogDescription>Subject: {preview?.subject}. Shown with sample member details.</DialogDescription>
          </DialogHeader>
          {preview && <EmailPreview html={preview.html} />}
          <DialogFooter><Button variant="outline" onClick={() => setPreview(null)}>Back to editing</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function NewSequenceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const refresh = useRefreshMessaging();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [stop, setStop] = useState('none');
  const [steps, setSteps] = useState<StepDraft[]>([emptyStep()]);
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { if (open) { setName(''); setDescription(''); setStop('none'); setSteps([emptyStep()]); setProblem(null); } }, [open]);
  const patch = (index: number, change: Partial<StepDraft>) => setSteps(current => current.map((step, position) => position === index ? { ...step, ...change } : step));
  const addEmail = () => setSteps(current => {
    const last = current[current.length - 1];
    const lastHours = delayHours(last);
    const nextDays = Number.isNaN(lastHours) ? 1 : Math.floor(lastHours / 24) + 2;
    return [...current, emptyStep(String(nextDays), 'days')];
  });
  const create = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('admin_create_sequence', { _name: name.trim(), _description: description.trim(), _stop_condition: stop, _steps: steps.map(toStepPayload) as unknown as Json });
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Sequence created. Add members to start sending.'); refresh(); onOpenChange(false); },
    onError: (error: Error) => setProblem(error.message),
  });
  const submit = () => { const found = sequenceProblem(name, steps); setProblem(found); if (!found) create.mutate(); };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>New sequence</DialogTitle>
          <DialogDescription>A series of emails for members you add by hand. They are sent in the daytime, at most one a day, with an unsubscribe link.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-5">
          <div className="grid gap-2">
            <Label htmlFor="sequence-name">Name</Label>
            <Input id="sequence-name" value={name} maxLength={80} onChange={event => setName(event.target.value)} placeholder="e.g. Spring challenge" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="sequence-description">What it is for (optional)</Label>
            <Input id="sequence-description" value={description} maxLength={300} onChange={event => setDescription(event.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="sequence-stop">When should it stop for a member?</Label>
            <Select value={stop} onValueChange={setStop}>
              <SelectTrigger id="sequence-stop"><SelectValue /></SelectTrigger>
              <SelectContent>{STOP_OPTIONS.map(option => <SelectItem key={option.value} value={option.value}>{option.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          {steps.map((step, index) => (
            <fieldset key={index} className="rounded-lg border p-4">
              <legend className="px-1 text-sm font-semibold">Email {index + 1}</legend>
              <StepFields id={`new-step-${index}`} step={step} onChange={change => patch(index, change)} />
              {steps.length > 1 && index === steps.length - 1 && (
                <Button type="button" variant="ghost" size="sm" className="mt-3 text-destructive" onClick={() => setSteps(current => current.slice(0, -1))}><Trash2 className="h-4 w-4" />Remove email {index + 1}</Button>
              )}
            </fieldset>
          ))}
          {steps.length < MAX_SEQUENCE_EMAILS && <Button type="button" variant="outline" onClick={addEmail}><Plus className="h-4 w-4" />Add another email</Button>}
          {problem && <p role="alert" className="text-sm font-medium text-destructive">{problem}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={create.isPending}>{create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Create sequence</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AddStepDialog({ sequence, onClose }: { sequence: { id: string; name: string; lastHours: number; count: number } | null; onClose: () => void }) {
  const refresh = useRefreshMessaging();
  const [step, setStep] = useState<StepDraft>(emptyStep());
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => { if (sequence) { setStep(emptyStep(String(Math.floor(sequence.lastHours / 24) + 2), 'days')); setProblem(null); } }, [sequence]);
  const add = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('admin_add_sequence_step', { _sequence_id: sequence!.id, _step: toStepPayload(step) as unknown as Json });
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Email added to the sequence'); refresh(); onClose(); },
    onError: (error: Error) => setProblem(error.message),
  });
  const submit = () => { if (!sequence) return; const found = stepProblem(step, sequence.count + 1, sequence.lastHours); setProblem(found); if (!found) add.mutate(); };

  return (
    <Dialog open={Boolean(sequence)} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add an email</DialogTitle>
          <DialogDescription>{sequence ? `Email ${sequence.count + 1} of ${sequence.name}. Members already part-way through will get it too.` : ''}</DialogDescription>
        </DialogHeader>
        <StepFields id="add-step" step={step} onChange={change => setStep(current => ({ ...current, ...change }))} />
        {problem && <p role="alert" className="text-sm font-medium text-destructive">{problem}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={add.isPending}>{add.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Add email</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface FoundMember { id: string; first_name: string | null; last_name: string | null; email: string }
const memberName = (member: FoundMember) => `${member.first_name ?? ''} ${member.last_name ?? ''}`.trim() || member.email;

/** Adds one member to a sequence by hand. `presetSequenceId` skips the sequence choice. */
export function EnrollMemberDialog({ open, onOpenChange, presetSequenceId }: { open: boolean; onOpenChange: (open: boolean) => void; presetSequenceId?: string }) {
  const refresh = useRefreshMessaging();
  const [sequenceId, setSequenceId] = useState('');
  const [search, setSearch] = useState('');
  const [member, setMember] = useState<FoundMember | null>(null);
  useEffect(() => { if (open) { setSequenceId(presetSequenceId ?? ''); setSearch(''); setMember(null); } }, [open, presetSequenceId]);
  const words = search.replace(/[,()%*\\"]/g, ' ').trim().toLowerCase().split(/\s+/).filter(Boolean);

  const sequences = useQuery({
    queryKey: ['message-sequences', 'names'],
    enabled: open,
    queryFn: async () => { const { data, error } = await supabase.from('message_sequences').select('id,name').order('name'); if (error) throw error; return data ?? []; },
  });
  const members = useQuery({
    queryKey: ['enroll-member-search', words.join(' ')],
    enabled: open && words.length > 0 && words[0].length >= 2,
    queryFn: async () => {
      const pattern = `"%${words[0]}%"`;
      const { data, error } = await supabase.from('profiles').select('id,first_name,last_name,email')
        .or(`first_name.ilike.${pattern},last_name.ilike.${pattern},email.ilike.${pattern}`)
        .not('email', 'ilike', '%@deleted.invalid').order('first_name').limit(40);
      if (error) throw error;
      return ((data ?? []) as FoundMember[]).filter(row => words.every(word => `${row.first_name ?? ''} ${row.last_name ?? ''} ${row.email}`.toLowerCase().includes(word))).slice(0, 8);
    },
  });
  const enroll = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc('admin_enroll_member', { _user_id: member!.id, _sequence_id: sequenceId });
      if (error) throw error;
      if (!data) throw new Error('This member could not be added to that sequence.');
    },
    onSuccess: () => { toast.success(`${memberName(member!)} added. Emails go out on the hour, in the daytime.`); refresh(); onOpenChange(false); },
    onError: (error: Error) => toast.error(error.message),
  });
  const sequenceName = sequences.data?.find(row => row.id === sequenceId)?.name;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a member to a sequence</DialogTitle>
          <DialogDescription>They start at the first email. A member who finished this sequence before starts again; someone already in it is not added twice.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="enroll-sequence">Sequence</Label>
            <Select value={sequenceId} onValueChange={setSequenceId} disabled={Boolean(presetSequenceId)}>
              <SelectTrigger id="enroll-sequence"><SelectValue placeholder={sequences.isLoading ? 'Loading…' : 'Choose a sequence'} /></SelectTrigger>
              <SelectContent>{(sequences.data ?? []).map(row => <SelectItem key={row.id} value={row.id}>{row.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="enroll-search">Member</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="enroll-search" value={search} onChange={event => { setSearch(event.target.value); setMember(null); }} placeholder="Search by name or email" className="pl-9" autoComplete="off" />
            </div>
            {members.isFetching && <p className="text-sm text-muted-foreground">Searching…</p>}
            {members.isError && <p role="alert" className="text-sm text-destructive">{(members.error as Error).message}</p>}
            {members.data && !members.isFetching && (members.data.length === 0
              ? <p className="text-sm text-muted-foreground">No member matches that search.</p>
              : (
                <ul className="divide-y rounded-lg border" aria-label="Matching members">
                  {members.data.map(row => (
                    <li key={row.id}>
                      <button type="button" aria-pressed={member?.id === row.id} onClick={() => setMember(row)}
                        className={`flex w-full flex-col items-start px-3 py-2 text-left text-sm transition-colors hover:bg-muted ${member?.id === row.id ? 'bg-primary/10 font-medium' : ''}`}>
                        <span>{memberName(row)}</span>
                        <span className="text-xs text-muted-foreground">{row.email}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => enroll.mutate()} disabled={!member || !sequenceId || enroll.isPending}>
            {enroll.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{member && sequenceName ? `Add ${memberName(member)}` : 'Add to sequence'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
