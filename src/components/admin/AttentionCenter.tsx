import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ChevronRight, CreditCard, Inbox, Mail, MessageSquare, PauseCircle, Phone, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { HoldDecisionDialog, type HoldDecision } from '@/components/admin/billing/HoldDecisionDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { personName, useMemberRequests, useMoveConsultation } from '@/hooks/useMemberRequests';
import { supabase } from '@/integrations/supabase/client';
import { centsToUsd } from '@/lib/reportingMetrics';
import { formatStudio } from '@/lib/studioTime';

export interface PastDueMember { user_id: string; member: string; email: string; phone?: string | null; since: string | null; plan: string }
interface Signals { past_due: PastDueMember[]; outstanding_cents: number; failed_messages: number }
interface Enquiry { key: string; source: 'website' | 'chat'; id: string; name: string; email: string | null; phone: string | null; topic: string | null; message: string | null; created_at: string }

const ENQUIRIES = ['admin-requests', 'enquiries'];
const PREVIEW = 3;
const shortDay = (value: string) => formatStudio(value, { month: 'short', day: 'numeric' });
const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

/** Everything waiting on the owner, from one place: requests to decide, people to contact and loose ends. */
export function useAttentionQueue(signals: Signals | undefined) {
  const requests = useMemberRequests();
  const deletions = useQuery({
    queryKey: ['admin-requests', 'deletion-count'],
    queryFn: async () => { const { count, error } = await supabase.from('account_requests').select('id', { count: 'exact', head: true }).eq('status', 'requested'); if (error) throw error; return count ?? 0; },
  });
  const enquiries = useQuery({
    queryKey: ENQUIRIES,
    queryFn: async () => {
      const [website, chat] = await Promise.all([
        supabase.from('contact_submissions').select('id,first_name,last_name,email,phone,interest,message,created_at').eq('status', 'new').order('created_at', { ascending: false }).limit(60),
        supabase.from('leads').select('id,name,email,phone,interest,conversation_summary,created_at').eq('status', 'new').order('created_at', { ascending: false }).limit(60),
      ]);
      if (website.error) throw website.error;
      if (chat.error) throw chat.error;
      return [
        ...(website.data ?? []).map((row): Enquiry => ({ key: `website:${row.id}`, source: 'website', id: row.id, name: `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim() || row.email, email: row.email, phone: row.phone, topic: row.interest, message: row.message, created_at: row.created_at })),
        ...(chat.data ?? []).map((row): Enquiry => ({ key: `chat:${row.id}`, source: 'chat', id: row.id, name: row.name || row.email || 'Website visitor', email: row.email, phone: row.phone, topic: row.interest, message: row.conversation_summary, created_at: row.created_at })),
      ].sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
  });
  const holds = (requests.data?.holds ?? []).filter(hold => hold.status === 'requested');
  const consultations = (requests.data?.consultations ?? []).filter(item => item.status === 'new');
  const pastDue = signals?.past_due ?? [];
  const looseEnds = signals ? [
    (deletions.data ?? 0) > 0 && { label: `${plural(deletions.data ?? 0, 'account deletion request')} to complete within 30 days`, to: '/admin/billing-settings?tab=requests' },
    signals.outstanding_cents > 0 && { label: `${centsToUsd(signals.outstanding_cents)} in unpaid invoices`, to: '/admin/reports?tab=revenue' },
    signals.failed_messages > 0 && { label: `${plural(signals.failed_messages, 'email')} failed to send in the last 2 days`, to: '/admin/messaging?tab=activity' },
  ].filter((item): item is { label: string; to: string } => Boolean(item)) : [];
  return {
    holds, consultations, pastDue, enquiries: enquiries.data ?? [], looseEnds,
    total: holds.length + consultations.length + pastDue.length + (enquiries.data?.length ?? 0) + looseEnds.length,
    /** False until every source has answered, so "all clear" is never shown early. */
    ready: Boolean(signals) && !requests.isLoading && !deletions.isLoading && !enquiries.isLoading,
  };
}
export type AttentionQueue = ReturnType<typeof useAttentionQueue>;

/** Marks website and chat enquiries as handled (or puts them back); the list updates before the server answers. */
function useEnquiryStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ items, handled }: { items: Enquiry[]; handled: boolean }) => {
      const website = items.filter(item => item.source === 'website').map(item => item.id);
      const chat = items.filter(item => item.source === 'chat').map(item => item.id);
      if (website.length) { const { error } = await supabase.from('contact_submissions').update({ status: handled ? 'handled' : 'new' }).in('id', website); if (error) throw error; }
      if (chat.length) { const { error } = await supabase.from('leads').update({ status: handled ? 'contacted' : 'new' }).in('id', chat); if (error) throw error; }
    },
    onMutate: async ({ items, handled }) => {
      await queryClient.cancelQueries({ queryKey: ENQUIRIES });
      const previous = queryClient.getQueryData<Enquiry[]>(ENQUIRIES);
      const gone = new Set(items.map(item => item.key));
      if (handled) queryClient.setQueryData<Enquiry[]>(ENQUIRIES, current => (current ?? []).filter(item => !gone.has(item.key)));
      return { previous };
    },
    onError: (error: Error, _variables, context) => { queryClient.setQueryData(ENQUIRIES, context?.previous); toast.error(error.message); },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ENQUIRIES }),
  });
}

function Item({ icon: Icon, kicker, when, title, to, children, actions }: { icon: LucideIcon; kicker: string; when?: string; title: string; to?: string; children?: ReactNode; actions: ReactNode }) {
  return (
    <li className="flex gap-3 py-4">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-urgency/15 text-urgency"><Icon className="h-4 w-4" aria-hidden /></span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="flex flex-wrap items-baseline gap-x-2 text-xs font-semibold uppercase tracking-wide text-urgency">{kicker}{when && <span className="font-normal normal-case tracking-normal text-muted-foreground">{when}</span>}</p>
        <p className="break-words font-medium">{to ? <Link to={to} className="underline-offset-4 hover:underline">{title}</Link> : title}</p>
        {children}
        <div className="flex flex-wrap gap-2 pt-0.5">{actions}</div>
      </div>
    </li>
  );
}

/** Call and email shortcuts that open the phone or mail app. */
function Reach({ phone, email, subject }: { phone?: string | null; email?: string | null; subject?: string }) {
  return (
    <>
      {phone && <Button asChild size="sm" variant="outline"><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}><Phone />Call</a></Button>}
      {email && <Button asChild size="sm" variant="outline"><a href={`mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`}><Mail />Email</a></Button>}
    </>
  );
}

function Message({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 140;
  return (
    <p className="whitespace-pre-line break-words text-sm text-muted-foreground">
      <span className={open || !long ? undefined : 'line-clamp-2'}>{text}</span>
      {long && <button type="button" aria-expanded={open} onClick={() => setOpen(value => !value)} className="mt-0.5 block text-xs font-semibold text-link underline-offset-4 hover:underline">{open ? 'Show less' : 'Read all'}</button>}
    </p>
  );
}

/** The owner's "Needs attention" list: every item can be settled where it sits. Renders nothing when the list is empty. */
export function AttentionCenter({ queue }: { queue: AttentionQueue }) {
  const [decision, setDecision] = useState<HoldDecision | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [clearing, setClearing] = useState(false);
  const moveConsultation = useMoveConsultation();
  const setStatus = useEnquiryStatus();
  if (queue.total === 0) return null;

  const handle = (item: Enquiry) => setStatus.mutate({ items: [item], handled: true }, {
    onSuccess: () => toast.success('Marked as handled', { action: { label: 'Undo', onClick: () => setStatus.mutate({ items: [item], handled: false }) } }),
  });
  const enquiries = showAll ? queue.enquiries : queue.enquiries.slice(0, PREVIEW);

  return (
    <section aria-labelledby="needs-attention" className="rounded-2xl border border-urgency/30 bg-urgency/[0.07] p-4 animate-fade-in">
      <h2 id="needs-attention" className="flex items-center gap-2 font-hero text-xl uppercase text-urgency"><AlertTriangle className="h-5 w-5" aria-hidden />Needs attention ({queue.total})</h2>
      <ul className="divide-y divide-urgency/15">
        {queue.holds.map(hold => (
          <Item key={hold.id} icon={PauseCircle} kicker="Hold request" when={shortDay(hold.created_at)} title={personName(hold.profiles)} to={`/admin/members/${hold.user_id}`}
            actions={<><Button size="sm" onClick={() => setDecision({ hold, mode: 'approve' })}>Approve</Button><Button size="sm" variant="outline" onClick={() => setDecision({ hold, mode: 'decline' })}>Decline</Button></>}>
            <p className="text-sm text-muted-foreground">{plural(hold.weeks, 'week')}{hold.memberships?.billing_period_end ? ` from ${shortDay(hold.memberships.billing_period_end)}` : ''} · “{hold.reason}”</p>
          </Item>
        ))}
        {queue.pastDue.map(member => (
          <Item key={member.user_id} icon={CreditCard} kicker="Payment past due" when={member.since ? `since ${shortDay(member.since)}` : undefined} title={member.member || member.email} to={`/admin/members/${member.user_id}`}
            actions={<><Reach phone={member.phone} email={member.email} subject="Your Drake Fitness membership payment" /><Button asChild size="sm" variant="ghost"><Link to={`/admin/members/${member.user_id}`}>Open member</Link></Button></>}>
            <p className="text-sm text-muted-foreground">{member.plan}. Card reminders are already going out automatically.</p>
          </Item>
        ))}
        {queue.consultations.map(item => (
          <Item key={item.id} icon={MessageSquare} kicker="Consultation request" when={shortDay(item.created_at)} title={personName(item.profiles)} to={`/admin/members/${item.user_id}`}
            actions={<><Reach phone={item.profiles?.phone} email={item.profiles?.email} subject="Your free mobility consultation at Drake Fitness" />
              <Button size="sm" variant="ghost" loading={moveConsultation.isPending && moveConsultation.variables?.id === item.id} loadingText="Updating…" disabled={moveConsultation.isPending} onClick={() => moveConsultation.mutate({ id: item.id, to: 'contacted' })}>Mark contacted</Button></>}>
            <Message text={`${item.goals}${item.availability ? `\nAvailable: ${item.availability}` : ''}`} />
          </Item>
        ))}
        {enquiries.map(item => (
          <Item key={item.key} icon={Inbox} kicker={item.source === 'chat' ? 'Chat lead' : 'Website message'} when={shortDay(item.created_at)} title={item.name}
            actions={<><Reach phone={item.phone} email={item.email} subject="Your message to Drake Fitness" /><Button size="sm" variant="ghost" disabled={setStatus.isPending} onClick={() => handle(item)}>Done</Button></>}>
            {item.message && <Message text={item.message} />}
          </Item>
        ))}
        {queue.enquiries.length > PREVIEW && (
          <li className="flex flex-wrap gap-2 py-3">
            <Button size="sm" variant="outline" aria-expanded={showAll} onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer messages' : `Show all ${queue.enquiries.length} messages`}</Button>
            {showAll && <Button size="sm" variant="ghost" onClick={() => setClearing(true)}>Clear all messages</Button>}
          </li>
        )}
        {queue.looseEnds.map(item => (
          <li key={item.label}><Link to={item.to} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-3.5 text-sm transition-[background-color,transform] duration-100 hover:bg-urgency/10 active:scale-[0.98]"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-urgency" /><span className="flex-1">{item.label}</span><ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /></Link></li>
        ))}
      </ul>
      <HoldDecisionDialog decision={decision} onClose={() => setDecision(null)} />
      <ConfirmDialog
        open={clearing} onOpenChange={setClearing} title="Clear every message?"
        description={`All ${queue.enquiries.length} website and chat messages will be marked as handled and leave this list. Nothing is deleted.`}
        confirmLabel="Clear all" busy={setStatus.isPending}
        onConfirm={() => setStatus.mutate({ items: queue.enquiries, handled: true }, { onSuccess: () => { toast.success('Messages cleared'); setClearing(false); setShowAll(false); } })}
      />
    </section>
  );
}
