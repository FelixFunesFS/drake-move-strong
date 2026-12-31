import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { CalendarCheck, Lightbulb, Link2, Mail, PencilLine, Send, Undo2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { formatStudioDate } from '@/lib/studioTime';
import { callApproval } from '@/lib/editorialApproval';

const statusLabel: Record<string, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  in_review: { label: 'Your review', variant: 'outline' },
  pending_owner: { label: 'Waiting on David', variant: 'secondary' },
  changes_requested: { label: 'Changes requested', variant: 'destructive' },
  approved: { label: 'Approved', variant: 'default' },
};

const QUICK_NOTES = ['Make the opening warmer and more relatable', 'Make it shorter and punchier', 'Make the coaching tip easier to try'];
interface QueueItem { id: string; status: string; title: string; source: string; owner_note: string | null; scheduled_for: string | null; previous_title: string | null }

/** Safari only allows copying inside the tap, so the link is handed over as a promise where supported. */
async function copyWhenReady(link: Promise<string>) {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': link.then(text => new Blob([text], { type: 'text/plain' })) })]); return true; } catch { /* fall through to plain text */ }
  }
  const text = await link;
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
const failed = (error: unknown) => toast.error(error instanceof Error ? error.message : 'That did not go through. Please try again.');

/** Every other week: three emailed ideas → one is written → internal review → David's one-click approval → scheduled Thursday post. */
export function EditorialQueue() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['editorial-editions'] });
  const { data = [], isError, refetch } = useQuery({
    queryKey: ['editorial-editions'],
    queryFn: async () => {
      const { data, error } = await supabase.from('editorial_editions').select('id,status,title,source,owner_note,scheduled_for,previous_title:edition->previous->draft->>title' as string).neq('status', 'archived').order('created_at', { ascending: false }).limit(8);
      if (error) throw error;
      return data as unknown as QueueItem[];
    },
  });
  const send = useMutation({
    mutationFn: (editionId: string) => callApproval<{ to: string }>({ action: 'submit', editionId }, 'The approval email could not be sent.'),
    onSuccess: data => { toast.success(`Sent to ${data.to} for approval`); refresh(); }, onError: failed,
  });
  const preview = useMutation({
    mutationFn: (editionId: string) => callApproval<{ to: string }>({ action: 'preview_email', editionId }, 'The preview email could not be sent.'),
    onSuccess: data => toast.success(`Preview sent to ${data.to}`), onError: failed,
  });
  const copy = useMutation({
    mutationFn: async (editionId: string) => {
      const link = callApproval<{ previewUrl: string }>({ action: 'preview_link', editionId }, 'The preview link could not be created.').then(data => data.previewUrl);
      const copied = await copyWhenReady(link);
      return { copied, url: await link };
    },
    onSuccess: ({ copied, url }) => toast[copied ? 'success' : 'message'](copied ? 'Private preview link copied' : 'Your preview link is ready', { description: 'Works without signing in for 14 days.', duration: 10000, action: { label: 'Open', onClick: () => window.open(url, '_blank', 'noopener') } }), onError: failed,
  });
  const restore = useMutation({
    mutationFn: (editionId: string) => callApproval<{ title: string }>({ action: 'restore', editionId }, 'The earlier version could not be brought back.'),
    onSuccess: () => { toast.success('Earlier version restored'); refresh(); }, onError: failed,
  });
  const revise = useMutation({
    mutationFn: (input: { editionId: string; note: string }) => callApproval<{ title: string }>({ action: 'revise', ...input }, 'The revision could not be created. The saved edition is unchanged.'),
    onSuccess: (data, input) => { setEditing(current => current === input.editionId ? null : current); refresh(); toast.success(`Revised: ${data.title}`, { duration: 10000, action: { label: 'Undo', onClick: () => restore.mutate(input.editionId) } }); }, onError: failed,
  });
  const navigate = useNavigate();
  const { data: openRound } = useQuery({
    queryKey: ['edition-ideas-open'],
    queryFn: async () => {
      const { data, error } = await supabase.from('editorial_pitches').select('id').eq('status', 'open').order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const ideas = useMutation({
    mutationFn: () => callApproval<{ to: string; emailed: boolean; pickPath: string }>({ action: 'pitch_now' }, 'The ideas could not be created. Please try again.'),
    onSuccess: data => { queryClient.invalidateQueries({ queryKey: ['edition-ideas-open'] }); toast[data.emailed ? 'success' : 'message'](data.emailed ? `Three ideas sent to ${data.to}` : 'Ideas are ready, but the email could not be sent', { duration: 10000, action: { label: 'Choose now', onClick: () => navigate(data.pickPath) } }); }, onError: failed,
  });
  const choose = useMutation({
    mutationFn: (roundId: string) => callApproval<{ pickPath: string }>({ action: 'pitch_link', roundId }, 'The ideas could not be opened.'),
    onSuccess: data => navigate(data.pickPath), onError: failed,
  });
  const ideaBar = <div className="mt-3 flex flex-wrap items-center gap-2">
    {openRound && <Button size="sm" loading={choose.isPending} loadingText="Opening…" onClick={() => choose.mutate(openRound.id)}><Lightbulb className="h-4 w-4" />Choose from three ideas</Button>}
    <Button size="sm" variant="outline" loading={ideas.isPending} loadingText="Writing ideas…" disabled={ideas.isPending} onClick={() => ideas.mutate()}><Mail className="h-4 w-4" />Email three new ideas</Button>
  </div>;
  const busy = send.isPending || revise.isPending || restore.isPending;
  const openRevision = (item: QueueItem) => { setEditing(item.id); setNote(item.owner_note ?? ''); };
  if (isError) return <p className="text-sm text-destructive">Approval queue unavailable. <button className="underline" onClick={() => refetch()}>Retry</button></p>;
  if (!data.length) return <section aria-labelledby="queue-title" className="rounded-lg border border-border bg-card p-4 text-foreground"><h2 id="queue-title" className="font-heading text-lg">Approval queue</h2><p className="mt-1 text-sm text-muted-foreground">Three ideas are emailed every other Tuesday. Add your own from the editorial studio.</p>{ideaBar}</section>;
  return <section aria-labelledby="queue-title" className="rounded-lg border border-border bg-card p-4 text-foreground">
    <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 id="queue-title" className="font-heading text-lg">Approval queue</h2><p className="text-xs text-muted-foreground">Ideas every other Tuesday · David approves · live Thursdays 9 AM</p></div>
    {ideaBar}
    <ul className="mt-3 divide-y divide-border">
      {data.map(item => {
        const s = statusLabel[item.status] ?? statusLabel.in_review;
        const open = editing === item.id;
        const revising = revise.isPending && revise.variables?.editionId === item.id;
        const wantsChanges = item.status === 'changes_requested';
        return <li key={item.id} className="space-y-3 py-4" aria-label={item.title}>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0"><p className="break-words font-medium">{item.title}</p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><Badge variant={s.variant}>{s.label}</Badge>{item.source === 'weekly' && <span>Auto-draft</span>}{item.source === 'picked' && <span>From your pick</span>}{item.scheduled_for && <span className="inline-flex items-center gap-1"><CalendarCheck className="h-3 w-3" />{formatStudioDate(item.scheduled_for)}</span>}</div>
              {item.owner_note && <p className="mt-2 break-words text-sm text-muted-foreground">David: “{item.owner_note}”</p>}</div>
            {item.status !== 'approved' && <div className="flex shrink-0 flex-wrap gap-2">
              <Button size="sm" variant={wantsChanges ? 'default' : 'outline'} aria-expanded={open} disabled={busy} onClick={() => open ? setEditing(null) : openRevision(item)}><PencilLine className="h-4 w-4" />{wantsChanges && item.owner_note ? 'Revise with David’s note' : 'Revise'}</Button>
              <Button size="sm" variant={item.status === 'in_review' ? 'default' : 'outline'} loading={send.isPending && send.variables === item.id} loadingText="Sending…" disabled={busy} onClick={() => send.mutate(item.id)}><Send className="h-4 w-4" />{item.status === 'pending_owner' ? 'Resend to David' : 'Send to David'}</Button></div>}
          </div>
          {open && <form className="space-y-3 rounded-lg border border-border bg-background p-4" onSubmit={event => { event.preventDefault(); revise.mutate({ editionId: item.id, note: note.trim() }); }}>
            <Label htmlFor={`revise-${item.id}`}>What should change?</Label>
            <Textarea id={`revise-${item.id}`} rows={3} maxLength={1000} value={note} disabled={revising} onChange={event => setNote(event.target.value)} />
            <div className="flex flex-wrap gap-2">{QUICK_NOTES.map(text => <Button key={text} type="button" size="sm" variant="outline" className="h-auto whitespace-normal py-2 text-left" disabled={revising} onClick={() => setNote(current => current.includes(text) ? current : [current.trim().replace(/[.!]+$/, ''), text].filter(Boolean).join('. '))}>{text}</Button>)}</div>
            {item.status === 'pending_owner' && <p className="text-sm text-muted-foreground">David’s current approval link will stop working. Send him the new version when it’s ready.</p>}
            <div className="flex flex-wrap items-center gap-2"><Button type="submit" size="sm" loading={revising} loadingText="Rewriting…" disabled={busy || note.trim().length < 3}>Rewrite this edition</Button><Button type="button" size="sm" variant="ghost" disabled={revising} onClick={() => setEditing(null)}>Cancel</Button></div>
            {revising && <p role="status" className="text-sm text-muted-foreground">Rewriting the article and newsletter together. This takes about a minute.</p>}
          </form>}
          <div className="flex flex-wrap gap-x-1 gap-y-1">
            <Button size="sm" variant="ghost" loading={copy.isPending && copy.variables === item.id} loadingText="Copying…" disabled={copy.isPending} onClick={() => copy.mutate(item.id)}><Link2 className="h-4 w-4" />Copy preview link</Button>
            <Button size="sm" variant="ghost" loading={preview.isPending && preview.variables === item.id} loadingText="Sending…" disabled={preview.isPending} onClick={() => preview.mutate(item.id)}><Mail className="h-4 w-4" />Email preview to Envision</Button>
            {item.previous_title && item.status !== 'approved' && <Button size="sm" variant="ghost" loading={restore.isPending && restore.variables === item.id} loadingText="Restoring…" disabled={busy} onClick={() => restore.mutate(item.id)}><Undo2 className="h-4 w-4" />Undo revision</Button>}
          </div>
        </li>; })}
    </ul>
  </section>;
}
