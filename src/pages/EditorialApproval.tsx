import { useState } from 'react';
import { Helmet } from 'react-helmet';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, MessageSquare } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { formatStudioDate } from '@/lib/studioTime';
import { EditionPicker } from '@/components/editorial/EditionPicker';

/** One private address for the editorial emails: choose an idea, read a preview, or give David's sign-off. */
export default function EditorialApproval() {
  const [params] = useSearchParams();
  const pick = params.get('pick');
  return pick ? <EditionPicker key={pick} token={pick} /> : <EditionReview />;
}

/** David's no-sign-in approval page, opened from the approval email. A button press (never the link itself) records the decision. */
function EditionReview() {
  const [params, setParams] = useSearchParams();
  const previewToken = params.get('preview') ?? '';
  const readOnly = Boolean(previewToken);
  const article = params.get('content') === 'article';
  const token = params.get('token') ?? '';
  const [mode, setMode] = useState<'approve' | 'changes'>(params.get('decision') === 'changes' ? 'changes' : 'approve');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ status: string; scheduledFor?: string } | null>(null);
  const [error, setError] = useState('');
  const { data, isLoading } = useQuery({
    queryKey: ['editorial-approval', token, previewToken], enabled: (previewToken || token).length > 30, retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('editorial-approval', { body: { action: readOnly ? 'preview' : 'view', token: previewToken || token } });
      if (error || data?.error) throw new Error('expired');
      return data as { title: string; status: string; scheduledFor: string | null; newsletterHtml: string; articleHtml: string; excerpt: string; subject: string };
    },
  });
  async function decide() {
    if (readOnly) return;
    setBusy(true); setError('');
    const { data: res, error: failure } = await supabase.functions.invoke('editorial-approval', { body: { action: 'decide', token, decision: mode, note: note || undefined } });
    setBusy(false);
    if (failure || res?.error) { setError(res?.error ?? 'That did not go through. Please try again.'); return; }
    setResult(res);
  }
  return <main className="min-h-dvh bg-background px-4 py-10 text-foreground">
    <Helmet><meta name="robots" content="noindex,nofollow" /><meta name="referrer" content="no-referrer" /></Helmet>
    <div className="mx-auto max-w-2xl space-y-6">
      <p className="font-hero text-sm uppercase tracking-wide text-muted-foreground">Drake Fitness · Edition</p>
      {isLoading ? <p role="status">Loading the edition…</p>
        : result ? <div className="rounded-lg border border-border bg-card p-6"><h1 className="font-heading text-2xl">{result.status === 'approved' ? 'Approved — thank you' : 'Got it — changes requested'}</h1><p className="mt-2 text-muted-foreground">{result.status === 'approved' ? `It goes live on the site ${formatStudioDate(result.scheduledFor!)} at 9 AM.` : 'Your note was sent to the editorial team. A revised edition will come back to you.'}</p></div>
        : !data ? <div className="rounded-lg border border-border bg-card p-6"><h1 className="font-heading text-2xl">This link has expired</h1><p className="mt-2 text-muted-foreground">It may already have been used. A new approval email will arrive with the next edition.</p></div>
        : !readOnly && data.status !== 'pending_owner' ? <div className="rounded-lg border border-border bg-card p-6"><h1 className="font-heading text-2xl">Already decided</h1><p className="mt-2 text-muted-foreground">{data.title}</p></div>
        : <>
          {readOnly && <p role="status" className="rounded-lg border border-border bg-card p-4 text-foreground">Private review preview · Opening this does not approve, publish or send anything. This link shows the latest saved edition.</p>}
          <h1 className="break-words font-heading text-3xl">{data.title}</h1>
          {!readOnly && <div className="rounded-lg border border-border bg-card p-4 sm:p-5 text-foreground">
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Your decision">
              <Button variant={mode === 'approve' ? 'default' : 'outline'} aria-pressed={mode === 'approve'} onClick={() => setMode('approve')}><Check className="h-4 w-4" />Approve</Button>
              <Button variant={mode === 'changes' ? 'default' : 'outline'} aria-pressed={mode === 'changes'} onClick={() => setMode('changes')}><MessageSquare className="h-4 w-4" />Request changes</Button>
            </div>
            <div className="mt-4 space-y-2"><Label htmlFor="approval-note">{mode === 'approve' ? 'Optional note' : 'What should change?'}</Label><Textarea id="approval-note" rows={3} maxLength={1000} value={note} onChange={e => setNote(e.target.value)} /></div>
            <Button className="mt-4 w-full" size="lg" loading={busy} loadingText="Saving…" disabled={mode === 'changes' && note.trim().length < 3} onClick={decide}>{mode === 'approve' ? `Approve for ${data.scheduledFor ? formatStudioDate(data.scheduledFor) : 'Thursday'}` : 'Send changes'}</Button>
            {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          </div>}
          <div className="flex flex-wrap gap-2" aria-label="Preview format">
            <Button variant={article ? 'default' : 'outline'} aria-pressed={article} onClick={() => setParams(previous => { previous.set('content', 'article'); return previous; }, { replace: true })}>Website article</Button>
            <Button variant={!article ? 'default' : 'outline'} aria-pressed={!article} onClick={() => setParams(previous => { previous.set('content', 'newsletter'); return previous; }, { replace: true })}>Newsletter email</Button>
          </div>
          {article ? <article className="rounded-lg border border-border bg-card p-5 text-foreground sm:p-8" aria-label="Website article preview">
            <p className="mb-6 text-muted-foreground">{data.excerpt}</p>
            <div className="editorial-body" dangerouslySetInnerHTML={{ __html: data.articleHtml }} />
          </article> : <>
          <p className="text-sm text-muted-foreground">Subject: <span className="text-foreground">{data.subject}</span></p>
          <iframe title="Newsletter preview" srcDoc={data.newsletterHtml} sandbox="" className="h-[70dvh] w-full rounded-lg border border-border bg-white" />
          </>}
        </>}
    </div>
  </main>;
}
