import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Archive, Eye, Pencil, Plus, Rocket, RotateCcw, Trash2, Trophy, Users } from 'lucide-react';
import { SEO } from '@/components/SEO';
import { Stat, StatGrid } from '@/components/admin/reports/shared';
import { ChallengeEditor } from '@/components/admin/challenges/ChallengeEditor';
import { ChallengeParticipants } from '@/components/admin/challenges/ChallengeParticipants';
import { CHALLENGE_ICONS } from '@/components/challenges/kinds';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { WithTip } from '@/components/ui/info-tip';
import { challengeError, challengeKeys } from '@/hooks/useChallenges';
import { supabase } from '@/integrations/supabase/client';
import { studioDateKey } from '@/lib/studioTime';
import { adminStateLabel, amountWithUnit, challengePace, challengePhase, formatAmount, formatChallengeDates, type AdminChallenge, type ChallengeStatus } from '@/lib/challenges';

type Step = 'publish' | 'archive' | 'republish' | 'delete';
const STEPS: Record<Step, { title: string; body: (challenge: AdminChallenge) => string; action: string; done: string; status?: ChallengeStatus; destructive?: boolean }> = {
  publish: { title: 'Publish this challenge?', body: c => `Members will see “${c.title}” on their home screen straight away and can join. You can still edit it afterwards.`, action: 'Publish', done: 'Published. Members can join now.', status: 'published' },
  republish: { title: 'Publish this challenge again?', body: c => `“${c.title}” returns to the members' challenge list with everyone's entries intact.`, action: 'Publish again', done: 'Published again.', status: 'published' },
  archive: { title: 'Archive this challenge?', body: c => `“${c.title}” leaves the challenge list and nobody new can join or log. Members who took part keep it in their history. Nothing is deleted.`, action: 'Archive', done: 'Archived.', status: 'archived' },
  delete: { title: 'Delete this draft?', body: c => `“${c.title}” is removed for good. Only a challenge nobody has joined can be deleted.`, action: 'Delete draft', done: 'Draft deleted.', destructive: true },
};
const BADGE: Record<ReturnType<typeof adminStateLabel>, 'outline' | 'info' | 'success' | 'warning' | 'secondary'> = {
  Draft: 'outline', Archived: 'outline', 'Starts soon': 'info', Running: 'success', 'Final entries': 'warning', Ended: 'secondary',
};

export default function AdminChallenges() {
  const queryClient = useQueryClient();
  const today = studioDateKey(new Date());
  const [editor, setEditor] = useState<{ challenge: AdminChallenge | null } | null>(null);
  const [viewing, setViewing] = useState<AdminChallenge | null>(null);
  const [pending, setPending] = useState<{ step: Step; challenge: AdminChallenge } | null>(null);

  const list = useQuery({
    queryKey: challengeKeys.admin,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_challenges');
      if (error) throw error;
      return data as unknown as AdminChallenge[];
    },
  });
  const apply = useMutation({
    mutationFn: async ({ step, challenge }: { step: Step; challenge: AdminChallenge }) => {
      const status = STEPS[step].status;
      const { error } = status
        ? await supabase.from('challenges').update({ status }).eq('id', challenge.id)
        : await supabase.from('challenges').delete().eq('id', challenge.id);
      if (error) throw error;
    },
    onSuccess: (_data, { step }) => { toast.success(STEPS[step].done); setPending(null); return queryClient.invalidateQueries({ queryKey: challengeKeys.all }); },
    onError: error => { toast.error(challengeError(error)); },
  });

  const challenges = list.data ?? [];
  const live = challenges.filter(challenge => challenge.status === 'published' && ['running', 'grace'].includes(challengePhase(challenge, today)));
  const sum = (pick: (challenge: AdminChallenge) => number) => live.reduce((total, challenge) => total + pick(challenge), 0);

  return (
    <>
      <SEO title="Challenges" description="Create and run studio challenges for Drake Fitness members." canonical="https://www.drake.fitness/admin/challenges" />
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="app-kicker">Free with membership</p>
            <h1 className="font-hero text-3xl uppercase">Challenges</h1>
            <p className="mt-1 max-w-prose text-sm text-muted-foreground">Set a goal, publish it, and members join and log from their phones. Nothing is charged.</p>
          </div>
          <Button variant="gold" onClick={() => setEditor({ challenge: null })}><Plus className="h-4 w-4" />New challenge</Button>
        </header>

        <StatGrid>
          <Stat label="Running now" value={live.length} hint={live.length === 1 ? 'challenge' : 'challenges'} tip="Published challenges that are inside their dates, or in the 3 days after the end when members can still add missed entries." />
          <Stat label="Taking part" value={formatAmount(sum(c => c.participants))} hint="sign-ups in running challenges" tip="A member in two running challenges is counted twice." />
          <Stat label="Active this week" value={formatAmount(sum(c => c.active_7d))} hint="logged in the last 7 days" tone={live.length > 0 && sum(c => c.active_7d) > 0 ? 'good' : undefined} tip="Sign-ups with at least one entry in the last 7 days. A falling number is the moment to mention the challenge in class." />
          <Stat label="Finishers" value={formatAmount(sum(c => c.finishers))} hint="in running challenges" tip="Members who have reached the goal." />
        </StatGrid>

        {list.isLoading ? (
          <div className="space-y-3"><Skeleton className="h-36 rounded-xl" /><Skeleton className="h-36 rounded-xl" /></div>
        ) : list.isError ? (
          <div role="alert" className="rounded-xl border border-destructive p-5 text-sm">
            <p className="text-destructive">{challengeError(list.error)}</p>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => list.refetch()}>Try again</Button>
          </div>
        ) : challenges.length === 0 ? (
          <div className="rounded-xl border border-dashed bg-card p-8 text-center text-foreground">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-highlight text-highlight-foreground"><Trophy className="h-6 w-6" aria-hidden /></span>
            <p className="mt-3 font-hero text-xl uppercase">No challenges yet</p>
            <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">Start with a ready-made 10,000 swing or 100-mile ruck challenge and adjust the goal, dates and reward.</p>
            <Button className="mt-4" onClick={() => setEditor({ challenge: null })}><Plus className="h-4 w-4" />Create the first one</Button>
          </div>
        ) : (
          <ul className="space-y-3">
            {challenges.map(challenge => {
              const Icon = CHALLENGE_ICONS[challenge.kind] ?? Trophy;
              const state = adminStateLabel(challenge, today);
              const pace = challengePace(challenge, null, today);
              const numbers = [
                { label: 'Taking part', value: formatAmount(challenge.participants) },
                { label: 'Active this week', value: formatAmount(challenge.active_7d) },
                { label: 'Finishers', value: formatAmount(challenge.finishers) },
                { label: 'Studio total', value: formatAmount(challenge.studio_total, challenge.decimals) },
              ];
              return (
                <li key={challenge.id} className="rounded-xl border bg-card p-4 text-foreground shadow-card sm:p-5">
                  <div className="flex items-start gap-3 sm:gap-4">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-highlight text-highlight-foreground"><Icon className="h-5 w-5" aria-hidden /></span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-hero text-xl uppercase leading-tight">{challenge.title}</h2>
                        <Badge variant={BADGE[state]}>{state}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{formatChallengeDates(challenge)} · {amountWithUnit(challenge, challenge.target)} · {amountWithUnit(challenge, pace.dailyTarget)} a day{pace.phase === 'running' ? ` · day ${pace.dayNumber} of ${pace.totalDays}` : ''}</p>
                    </div>
                  </div>
                  {challenge.status !== 'draft' && (
                    <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {numbers.map(item => (
                        <div key={item.label} className="rounded-lg bg-surface-2 px-3 py-2">
                          <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{item.label}</dt>
                          <dd className="font-hero text-xl leading-tight">{item.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
                    {challenge.status === 'draft' && <Button size="sm" onClick={() => setPending({ step: 'publish', challenge })}><Rocket className="h-4 w-4" />Publish</Button>}
                    {challenge.status !== 'draft' && <Button size="sm" variant={challenge.status === 'published' ? 'default' : 'outline'} onClick={() => setViewing(challenge)}><Users className="h-4 w-4" />Participants</Button>}
                    {challenge.status !== 'archived' && <Button size="sm" variant="outline" onClick={() => setEditor({ challenge })}><Pencil className="h-4 w-4" />Edit</Button>}
                    <WithTip tip={challenge.status === 'draft' ? 'See the draft exactly as a member would. Only you can open it.' : 'Open the member view of this challenge.'}>
                      <Button asChild size="sm" variant="outline"><Link to={`/member/challenges/${challenge.id}`}><Eye className="h-4 w-4" />{challenge.status === 'draft' ? 'Preview' : 'Member view'}</Link></Button>
                    </WithTip>
                    {challenge.status === 'archived' && <Button size="sm" variant="outline" onClick={() => setPending({ step: 'republish', challenge })}><RotateCcw className="h-4 w-4" />Publish again</Button>}
                    {challenge.status === 'published' && (
                      <WithTip tip="Takes it off the members' list without deleting anyone's entries.">
                        <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground" onClick={() => setPending({ step: 'archive', challenge })}><Archive className="h-4 w-4" />Archive</Button>
                      </WithTip>
                    )}
                    {challenge.status === 'draft' && <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground hover:text-destructive" onClick={() => setPending({ step: 'delete', challenge })}><Trash2 className="h-4 w-4" />Delete</Button>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ChallengeEditor open={Boolean(editor)} onOpenChange={open => { if (!open) setEditor(null); }} challenge={editor?.challenge ?? null} today={today} />
      <ChallengeParticipants challenge={viewing} onClose={() => setViewing(null)} />
      <Dialog open={Boolean(pending)} onOpenChange={open => { if (!open) setPending(null); }}>
        {pending && (
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="font-hero text-2xl uppercase tracking-normal">{STEPS[pending.step].title}</DialogTitle>
              <DialogDescription>{STEPS[pending.step].body(pending.challenge)}</DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="ghost" onClick={() => setPending(null)}>Cancel</Button>
              <Button loading={apply.isPending} loadingText="Working…" variant={STEPS[pending.step].destructive ? 'destructive' : 'default'} disabled={apply.isPending} onClick={() => apply.mutate(pending)}>{STEPS[pending.step].action}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
