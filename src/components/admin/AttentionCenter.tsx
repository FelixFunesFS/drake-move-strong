import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ChevronRight, CreditCard, Inbox, Mail, MessageSquare, PauseCircle, Phone, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { HoldDecisionDialog, type HoldDecision } from '@/components/admin/billing/HoldDecisionDialog';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { fetchEnquiries, useEnquiryStatus, type AttentionQueue, type Enquiry } from '@/hooks/useAttentionQueue';
import { useMoveConsultation } from '@/hooks/useMemberRequests';
import { personName } from '@/lib/people';
import { formatStudio } from '@/lib/studioTime';

const PREVIEW = 3;
const shortDay = (value: string) => formatStudio(value, { month: 'short', day: 'numeric' });
const plural = (count: number, one: string) => `${count} ${count === 1 ? one : `${one}s`}`;

function Item({ id, icon: Icon, kicker, when, title, to, children, actions }: { id?: string; icon: LucideIcon; kicker: string; when?: string; title: string; to?: string; children?: ReactNode; actions: ReactNode }) {
  return (
    <li id={id} className="flex scroll-mt-24 gap-3 py-4">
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
    <p className="break-words text-sm text-muted-foreground">
      {open || !long ? <span className="whitespace-pre-line">{text}</span> : <span className="line-clamp-2">{text.replace(/\s+/g, ' ')}</span>}
      {long && <Button type="button" variant="link" size="sm" aria-expanded={open} onClick={() => setOpen(value => !value)} className="mt-0.5 block px-0 text-xs">{open ? 'Show less' : 'Read all'}</Button>}
    </p>
  );
}

/** The owner's "Needs attention" list: every item can be settled where it sits. Renders nothing when the list is empty. */
export function AttentionCenter({ queue }: { queue: AttentionQueue }) {
  const [params] = useSearchParams();
  const focused = params.get('inquiry');
  const [decision, setDecision] = useState<HoldDecision | null>(null);
  const [showAll, setShowAll] = useState(Boolean(focused));
  const [reviewExcluded, setReviewExcluded] = useState(false);
  const [clearing, setClearing] = useState(false);
  const moveConsultation = useMoveConsultation();
  const setStatus = useEnquiryStatus();
  const excluded = useQuery({ queryKey: ['excluded-enquiries'], queryFn: () => fetchEnquiries(['spam', 'test', 'handled', 'contacted']), enabled: reviewExcluded });
  useEffect(() => {
    if (focused) { setShowAll(true); document.getElementById(`inquiry-${focused}`)?.scrollIntoView({ block: 'center' }); }
  }, [focused, queue.enquiries]);

  const handle = (item: Enquiry) => setStatus.mutate({ items: [item], handled: true }, {
    onSuccess: () => toast.success('Marked as handled', { action: { label: 'Undo', onClick: () => setStatus.mutate({ items: [item], restore: true }) } }),
  });
  const ignore = (item: Enquiry) => setStatus.mutate({ items: [item], status: 'spam' }, {
    onSuccess: () => toast.success('Moved to ignored messages', { duration: 8000, action: { label: 'Undo', onClick: () => setStatus.mutate({ items: [item], restore: true }) } }),
  });
  const enquiries = showAll ? queue.enquiries : queue.enquiries.slice(0, PREVIEW);

  return (
    <>
    {queue.total > 0 && (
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
          <Item id={`inquiry-${item.key}`} key={item.key} icon={Inbox} kicker={item.source === 'chat' ? 'Chat inquiry' : 'Website inquiry'} when={`Submitted ${formatStudio(item.created_at, { month: 'short', day: 'numeric', year: 'numeric' })}`} title={item.name}
            actions={<><Reach phone={item.phone} email={item.email} subject="Your message to Drake Fitness" /><Button size="sm" variant="ghost" loading={setStatus.isPending && setStatus.variables?.items[0]?.id === item.id} disabled={setStatus.isPending} onClick={() => handle(item)}>Mark handled</Button><Button size="sm" variant="ghost" disabled={setStatus.isPending} onClick={() => ignore(item)}>Spam / Ignore</Button></>}>
            {item.topic && <p className="text-xs text-muted-foreground">{item.topic}</p>}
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
    </section>)}
    <Button size="sm" variant="link" className="justify-self-start px-0" onClick={() => setReviewExcluded(true)}>Review past & ignored messages</Button>
    <Dialog open={reviewExcluded} onOpenChange={setReviewExcluded}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Past & ignored messages</DialogTitle><DialogDescription>Handled, hidden, spam and test submissions are preserved here. Restore an inquiry to Needs attention.</DialogDescription></DialogHeader>
        {excluded.isLoading ? <p role="status">Loading messages…</p> : excluded.isError ? <div role="alert"><p>Messages could not be loaded.</p><Button variant="outline" onClick={() => excluded.refetch()}>Try again</Button></div> : excluded.data?.length ? <ul className="divide-y">{excluded.data.map(item => <Item key={item.key} icon={Inbox} kicker={item.status === 'test' ? 'Test submission' : item.status === 'spam' ? 'Ignored' : 'Past inquiry'} title={item.name} when={formatStudio(item.created_at, { month: 'short', day: 'numeric', year: 'numeric' })} actions={<Button size="sm" variant="outline" disabled={setStatus.isPending} onClick={() => setStatus.mutate({ items: [item], status: 'new' }, { onSuccess: () => toast.success('Inquiry restored', { action: { label: 'Undo', onClick: () => setStatus.mutate({ items: [item], restore: true }) } }) })}>Restore</Button>}>
          {item.message && <Message text={item.message} />}
        </Item>)}</ul> : <p className="text-muted-foreground">No past or ignored messages.</p>}
      </DialogContent>
    </Dialog>
    </>
  );
}
