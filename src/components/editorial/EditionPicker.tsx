import { useState } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { callApproval } from '@/lib/editorialApproval';
import { cn } from '@/lib/utils';

interface Round {
  status: 'open' | 'writing' | 'picked' | 'passed' | 'expired';
  pitches: { label: string; title: string; subject: string; hook: string }[];
  pickedIndex: number | null; error: string | null; previewPath: string | null;
}
const panel = 'rounded-lg border border-border bg-card p-6 text-foreground';

/** No-sign-in choice opened from the ideas email. The email link preselects; only the button here starts the writing. */
export function EditionPicker({ token }: { token: string }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [choice, setChoice] = useState(/^[123]$/.test(params.get('choice') ?? '') ? params.get('choice')! : '');
  const [note, setNote] = useState('');
  const round = useQuery({
    queryKey: ['edition-ideas', token], retry: false,
    queryFn: () => callApproval<Round>({ action: 'pitches', token }, 'expired'),
    refetchInterval: query => query.state.data?.status === 'writing' ? 5000 : false,
  });
  const pick = useMutation({
    mutationFn: () => callApproval({ action: 'pick', token, choice: Number(choice), note: note.trim() || undefined }, 'That did not go through. Please try again.'),
    onSettled: () => round.refetch(),
  });
  const more = useMutation({
    mutationFn: () => callApproval<{ pickPath: string }>({ action: 'repitch', token, note: note.trim() || undefined }, 'New ideas could not be created. Please try again.'),
    onSuccess: ({ pickPath }) => { navigate(pickPath, { replace: true }); window.scrollTo(0, 0); },
  });
  const data = round.data;
  const busy = pick.isPending || more.isPending;
  const problem = pick.error?.message ?? more.error?.message ?? data?.error;
  const chosen = data?.pickedIndex != null ? data.pitches[data.pickedIndex] : undefined;
  return <main className="min-h-dvh bg-background px-4 py-10 text-foreground">
    <Helmet><title>Pick the next edition | Drake Fitness</title><meta name="robots" content="noindex,nofollow" /><meta name="referrer" content="no-referrer" /></Helmet>
    <div className="mx-auto max-w-2xl space-y-6">
      <p className="font-hero text-sm uppercase tracking-wide text-muted-foreground">Drake Fitness · Next edition</p>
      {round.isLoading ? <p role="status">Loading the ideas…</p>
        : !data ? <div className={panel}><h1 className="font-heading text-2xl">These ideas could not be opened</h1><p className="mt-2 text-muted-foreground">The link may have expired. Try again, or open the latest ideas email.</p><Button className="mt-4" variant="outline" onClick={() => round.refetch()}>Try again</Button></div>
        : data.status === 'writing' ? <div className={panel} role="status"><h1 className="font-heading text-2xl">Writing your edition</h1><p className="mt-2 break-words font-medium">{chosen?.title}</p><p className="mt-3 flex items-start gap-2 text-muted-foreground"><Loader2 className="mt-1 h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />This takes about two minutes. You can close this page; the finished edition will be emailed to you.</p></div>
        : data.status === 'picked' ? <div className={panel}><h1 className="font-heading text-2xl">Your edition is ready to review</h1><p className="mt-2 break-words text-muted-foreground">{chosen?.title}</p>{data.previewPath && <Button asChild className="mt-4"><Link to={data.previewPath}>Read the edition</Link></Button>}<p className="mt-4 text-sm text-muted-foreground">Nothing is published. The other two ideas are saved for a later round.</p></div>
        : data.status !== 'open' ? <div className={panel}><h1 className="font-heading text-2xl">Newer ideas are out</h1><p className="mt-2 text-muted-foreground">This set was replaced. Open the latest ideas email to choose.</p></div>
        : <>
          <div><h1 className="font-heading text-3xl">Which one would you open?</h1><p className="mt-2 text-muted-foreground">Choose one and the full article and newsletter get written for your review. Nothing is published.</p></div>
          <RadioGroup value={choice} onValueChange={setChoice} disabled={busy} aria-label="Edition ideas" className="gap-3">
            {data.pitches.map((pitch, index) => {
              const value = String(index + 1);
              return <Label key={value} htmlFor={`idea-${value}`} className={cn('flex cursor-pointer items-start gap-4 rounded-lg border bg-card p-5 text-foreground transition-colors', choice === value ? 'border-primary ring-1 ring-primary' : 'border-border hover:border-primary/50')}>
                <RadioGroupItem id={`idea-${value}`} value={value} aria-label={`Option ${value}: ${pitch.title}`} className="mt-1 shrink-0" />
                <span className="min-w-0 space-y-2"><span className="block text-sm font-normal text-muted-foreground">Option {value} · {pitch.label}</span><span className="block break-words font-heading text-xl font-semibold leading-snug">{pitch.title}</span><span className="block break-words text-base font-normal leading-relaxed">{pitch.hook}</span><span className="block break-words text-sm font-normal text-muted-foreground">Email subject: {pitch.subject}</span></span>
              </Label>;
            })}
          </RadioGroup>
          <div className="space-y-2"><Label htmlFor="idea-note">Anything to add or steer? (optional)</Label><Textarea id="idea-note" rows={2} maxLength={1000} value={note} disabled={busy} onChange={event => setNote(event.target.value)} /></div>
          {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
          <div className="flex flex-col gap-2">
            <Button size="lg" className="w-full" disabled={!choice || busy} loading={pick.isPending} loadingText="Starting…" onClick={() => { more.reset(); pick.mutate(); }}>{choice ? `Write option ${choice}` : 'Choose an option'}</Button>
            <Button variant="ghost" className="w-full" disabled={busy} loading={more.isPending} loadingText="Finding three new ideas…" onClick={() => { pick.reset(); more.mutate(); }}>None of these, show me three more</Button>
          </div>
        </>}
    </div>
  </main>;
}
