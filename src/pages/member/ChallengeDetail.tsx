import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, Gift, Share2, Trophy } from 'lucide-react';
import { SEO } from '@/components/SEO';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ChallengeBoard } from '@/components/challenges/ChallengeBoard';
import { DailyBars, Milestones } from '@/components/challenges/ChallengeInsights';
import { EntryList } from '@/components/challenges/EntryList';
import { JoinDialog } from '@/components/challenges/JoinDialog';
import { LogPanel } from '@/components/challenges/LogPanel';
import { ProgressRing } from '@/components/challenges/ProgressRing';
import { CHALLENGE_ICONS } from '@/components/challenges/kinds';
import { useChallengeActions, useChallengeDetail } from '@/hooks/useChallenges';
import { formatStudio } from '@/lib/studioTime';
import { cn } from '@/lib/utils';
import { amountWithUnit, canJoinChallenge, challengePace, daysBetween, formatAmount, formatChallengeDates, formatChallengeDay, paceSentence, phaseLabel } from '@/lib/challenges';

const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : Math.min(n % 10, 4) % 4]}`;
const heroButton = 'bg-primary-foreground text-primary hover:bg-primary-foreground/90';

export default function MemberChallengeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const detail = useChallengeDetail(id);
  const { removeEntry, leave } = useChallengeActions();
  const [joining, setJoining] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const back = <Button asChild variant="ghost" size="sm" className="-ml-2 text-muted-foreground normal-case tracking-normal"><Link to="/member/challenges"><ArrowLeft className="h-4 w-4" />All challenges</Link></Button>;

  if (detail.isLoading) return <div className="space-y-4">{back}<Skeleton className="h-72 rounded-2xl" /><Skeleton className="h-40 rounded-xl" /></div>;
  if (detail.isError || !detail.data) {
    return (
      <div className="space-y-4">
        {back}
        <div role="alert" className="rounded-xl border bg-card p-8 text-center text-foreground">
          <p className="font-hero text-xl uppercase">This challenge isn't available</p>
          <p className="mt-1 text-sm text-muted-foreground">It may have been closed, or the link is out of date.</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => detail.refetch()}>Try again</Button>
        </div>
      </div>
    );
  }

  const { challenge, today, eligible, entries, days, board } = detail.data;
  const me = challenge.me;
  const pace = challengePace(challenge, me, today);
  const Icon = CHALLENGE_ICONS[challenge.kind] ?? Trophy;
  const finished = pace.status === 'finished';
  const joinable = !me && canJoinChallenge(challenge, today);
  const loggable = Boolean(me) && eligible && challenge.status === 'published' && (pace.phase === 'running' || pace.phase === 'grace');
  const preview = challenge.status === 'draft';

  const share = async () => {
    const text = `I finished the ${challenge.title} at Drake Fitness: ${amountWithUnit(challenge, challenge.target)}.`;
    try {
      if (navigator.share) await navigator.share({ text, url: 'https://www.drake.fitness' });
      else { await navigator.clipboard.writeText(`${text} https://www.drake.fitness`); toast.success('Copied. Paste it anywhere you like.'); }
    } catch (error) {
      // Closing the share sheet is not a failure.
      if ((error as Error)?.name !== 'AbortError') toast.error('Sharing is not available on this device.');
    }
  };

  const facts = [
    { label: 'Goal', value: amountWithUnit(challenge, challenge.target) },
    { label: 'Dates', value: formatChallengeDates(challenge) },
    { label: 'Even pace', value: `${amountWithUnit(challenge, pace.dailyTarget)} a day` },
  ];
  const untilStart = daysBetween(today, challenge.starts_on);
  const tiles = me ? [
    { label: 'Today', value: formatAmount(me.today_total, challenge.decimals), hint: pace.phase === 'running' ? `pace: ${formatAmount(pace.dailyTarget, challenge.decimals)} a day` : challenge.unit_many },
    { label: finished ? 'Extra' : 'To go', value: formatAmount(finished ? pace.total - challenge.target : pace.remaining, challenge.decimals), hint: finished ? 'past the goal' : pace.perDayToFinish ? `${formatAmount(pace.perDayToFinish, challenge.decimals)} a day` : challenge.unit_many },
    pace.phase === 'upcoming'
      ? { label: 'Starts in', value: String(untilStart), hint: `${untilStart === 1 ? 'day' : 'days'} · opens ${formatChallengeDay(challenge.starts_on)}` }
      : { label: 'Days left', value: String(pace.daysLeft), hint: `${pace.phase === 'running' ? 'ends' : 'ended'} ${formatChallengeDay(challenge.ends_on)}` },
  ] : [];

  return (
    <>
      <SEO title={challenge.title} description="A Drake Fitness studio challenge, free with your membership." canonical="https://www.drake.fitness/member/challenges" />
      <div className="space-y-4 sm:space-y-5">
        {back}
        {preview && <p role="status" className="rounded-xl border border-dashed bg-card p-3 text-sm text-foreground">Preview of a draft. Members cannot see or join it until you publish it.</p>}

        <section aria-labelledby="challenge-title" className="relative overflow-hidden rounded-2xl bg-primary p-5 text-primary-foreground shadow-[0_18px_40px_-18px_hsl(var(--primary)/0.7)] sm:p-7">
          <Icon aria-hidden className={cn('pointer-events-none absolute -right-6 -top-6 h-40 w-40 opacity-[0.08]', me && 'md:hidden')} strokeWidth={1.25} />
          <div className="relative flex flex-col gap-5 md:flex-row md:items-center md:gap-8">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary-foreground/80">Member perk · {phaseLabel(challenge, pace)}</p>
              <h1 id="challenge-title" className="mt-1 font-hero text-3xl uppercase leading-[1.05] sm:text-4xl">{challenge.title}</h1>
              {challenge.tagline && <p className="mt-2 max-w-prose text-primary-foreground/90">{challenge.tagline}</p>}

              {me ? (
                <p className="mt-4 font-heading text-lg font-semibold" aria-live="polite">
                  {finished && me.finish_place ? `${ordinal(me.finish_place)} to finish · ${formatStudio(me.completed_at!, { month: 'long', day: 'numeric' })}` : paceSentence(challenge, pace)}
                </p>
              ) : (
                <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-primary-foreground/20 pt-4">
                  {facts.map(fact => (
                    <div key={fact.label}>
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-primary-foreground/80">{fact.label}</dt>
                      <dd className="mt-0.5 text-sm font-semibold sm:text-base">{fact.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2">
                {joinable && eligible && <Button variant="gold" size="lg" onClick={() => setJoining(true)}>Join the challenge</Button>}
                {joinable && !eligible && <Button asChild className={heroButton}><Link to="/member/billing">Start a membership to join</Link></Button>}
                {finished && <Button className={heroButton} onClick={share}><Share2 className="h-4 w-4" />Share your finish</Button>}
                {!me && !joinable && !preview && <p className="text-sm text-primary-foreground/90">This challenge has ended.</p>}
              </div>
              {joinable && <p className="mt-3 text-sm text-primary-foreground/80">{challenge.participants > 0 ? `${formatAmount(challenge.participants)} ${challenge.participants === 1 ? 'member is' : 'members are'} in. ` : ''}Free with your membership; nothing to pay.</p>}
            </div>

            {me && (
              <ProgressRing
                percent={pace.percent} pacePercent={pace.phase === 'running' ? pace.pacePercent : null} finished={finished}
                label={`${formatAmount(pace.total, challenge.decimals)} of ${amountWithUnit(challenge, challenge.target)} done, ${Math.floor(pace.percent)} percent`}
                className="mx-auto md:mx-0"
              >
                {finished && <Trophy className="mb-1 h-5 w-5 text-accent" aria-hidden />}
                <span className="font-hero text-4xl leading-none">{formatAmount(pace.total, challenge.decimals)}</span>
                <span className="mt-1 text-xs text-primary-foreground/80">of {amountWithUnit(challenge, challenge.target)}</span>
              </ProgressRing>
            )}
          </div>
        </section>

        {me && !eligible && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-sm text-foreground">
            <p className="min-w-0 flex-1"><strong className="block font-semibold">Logging is paused.</strong><span className="text-muted-foreground">Challenges come with membership. Your entries are kept and you can pick up where you left off.</span></p>
            <Button asChild><Link to="/member/billing">Resume membership</Link></Button>
          </div>
        )}

        {loggable && <LogPanel challenge={challenge} today={today} days={days} />}

        {me && (
          <dl className="grid grid-cols-3 gap-2 sm:gap-4">
            {tiles.map(tile => (
              <div key={tile.label} className="rounded-xl border bg-card p-3 text-foreground sm:p-4">
                <dt className="app-kicker">{tile.label}</dt>
                <dd className="mt-1 truncate font-hero text-2xl leading-tight sm:text-3xl">{tile.value}</dd>
                <dd className="mt-0.5 text-xs text-muted-foreground">{tile.hint}</dd>
              </div>
            ))}
          </dl>
        )}

        <div className="grid gap-4 sm:gap-5 lg:grid-cols-2 lg:items-start">
          <div className="space-y-4 sm:space-y-5">
            {me && <Milestones challenge={challenge} total={pace.total} />}
            {me && <DailyBars challenge={challenge} pace={pace} days={days} today={today} />}
            {(challenge.description || challenge.reward) && (
              <section aria-labelledby="about-heading" className="rounded-xl border bg-card p-4 text-foreground sm:p-5">
                <h2 id="about-heading" className="app-kicker">How it works</h2>
                {challenge.description && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{challenge.description}</p>}
                {challenge.reward && (
                  <p className="mt-3 flex items-start gap-2.5 rounded-lg bg-surface-2 p-3 text-sm"><Gift className="mt-0.5 h-4 w-4 shrink-0 text-focal-strong" aria-hidden /><span><strong className="font-semibold">For finishers:</strong> {challenge.reward}</span></p>
                )}
              </section>
            )}
          </div>
          <div className="space-y-4 sm:space-y-5">
            <ChallengeBoard challenge={challenge} board={board} />
            {me && <EntryList challenge={challenge} entries={entries} today={today} editable={loggable} busyId={removeEntry.isPending ? removeEntry.variables : null} onRemove={entryId => removeEntry.mutate(entryId)} />}
          </div>
        </div>

        {me && (
          <div className="pt-2 text-center">
            {leaving ? (
              <div className="mx-auto max-w-md rounded-xl border border-destructive/40 bg-card p-4 text-sm text-foreground">
                <p>Leaving removes your {entries.length ? `${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` : 'place'} and takes you off the studio board. This cannot be undone.</p>
                <div className="mt-3 flex justify-center gap-2">
                  <Button variant="destructive" disabled={leave.isPending} onClick={() => leave.mutate(challenge.id, { onSuccess: () => navigate('/member/challenges') })}>{leave.isPending ? 'Leaving…' : 'Leave challenge'}</Button>
                  <Button variant="ghost" onClick={() => setLeaving(false)}>Stay in</Button>
                </div>
              </div>
            ) : (
              <Button variant="link" className="text-muted-foreground normal-case tracking-normal" onClick={() => setLeaving(true)}>Leave this challenge</Button>
            )}
          </div>
        )}
      </div>
      {joinable && eligible && <JoinDialog challenge={challenge} pace={pace} open={joining} onOpenChange={setJoining} />}
    </>
  );
}
