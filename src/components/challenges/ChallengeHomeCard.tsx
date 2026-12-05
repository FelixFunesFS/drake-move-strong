import { Link } from 'react-router-dom';
import { ChevronRight, Plus, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useChallengeActions, useChallengeOverview } from '@/hooks/useChallenges';
import { warmOnIntent } from '@/lib/portalScreens';
import { amountWithUnit, canJoinChallenge, challengePace, challengePhase, formatAmount, formatChallengeDates, paceSentence, phaseLabel } from '@/lib/challenges';
import { ProgressRing } from './ProgressRing';
import { CHALLENGE_ICONS } from './kinds';

/**
 * The member home's challenge spot: the challenge they are in (with one-tap logging for today),
 * or an invitation to the open one. Renders nothing when there is no challenge to show.
 */
export function ChallengeHomeCard() {
  const { data } = useChallengeOverview();
  const { log } = useChallengeActions();
  if (!data) return null;

  const { today, eligible } = data;
  const open = (phase: string) => phase === 'running' || phase === 'grace';
  const mine = data.challenges.filter(challenge => challenge.me && challenge.status === 'published');
  const current = mine.find(challenge => open(challengePhase(challenge, today)) && challenge.me!.total < challenge.target)
    ?? mine.find(challenge => open(challengePhase(challenge, today)))
    ?? mine.find(challenge => challengePhase(challenge, today) === 'upcoming');
  const invite = current ? undefined : data.challenges.find(challenge => !challenge.me && canJoinChallenge(challenge, today));

  if (current) {
    const pace = challengePace(current, current.me, today);
    const href = `/member/challenges/${current.id}`;
    const canLog = pace.phase === 'running';
    const left = current.max_per_day - current.me!.today_total;
    return (
      <section aria-labelledby="home-challenge" className="rounded-xl border bg-card text-foreground">
        <Link to={href} {...warmOnIntent('/member/challenges/:id')} aria-label={`Open ${current.title}`} className="group flex items-center gap-4 rounded-xl p-4 transition-colors hover:bg-surface-2 sm:p-5">
          <ProgressRing percent={pace.percent} size={76} stroke={8} finished={pace.status === 'finished'} label={`${Math.floor(pace.percent)}% of the goal done`} className="text-primary">
            <span className="font-hero text-lg leading-none text-foreground">{Math.floor(pace.percent)}%</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <h2 id="home-challenge" className="app-kicker">Your challenge · {phaseLabel(current, pace)}</h2>
            <p className="mt-0.5 line-clamp-2 font-hero text-xl uppercase leading-tight">{current.title}</p>
            <p className="mt-0.5 text-sm text-muted-foreground"><span className="font-semibold text-foreground">{formatAmount(pace.total, current.decimals)}</span> of {amountWithUnit(current, current.target)} · {paceSentence(current, pace)}</p>
          </div>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
        </Link>
        {canLog && current.quick_add.length > 0 && (
          <div className="grid gap-2 border-t p-3 sm:px-5" style={{ gridTemplateColumns: `repeat(${current.quick_add.length}, minmax(0, 1fr))` }}>
            {current.quick_add.map(amount => (
              <Button
                key={amount} variant="outline" disabled={log.isPending || amount > left}
                title={amount > left ? `Over the daily limit of ${amountWithUnit(current, current.max_per_day)}` : undefined}
                aria-label={`Add ${amountWithUnit(current, amount)} for today`}
                onClick={() => log.mutate({ challenge: current, amount })}
                className="h-12 gap-1 border-tide/40 font-hero text-lg normal-case tracking-normal hover:border-tide hover:bg-highlight hover:text-highlight-foreground"
              ><Plus className="h-4 w-4" aria-hidden />{formatAmount(amount, current.decimals)}</Button>
            ))}
          </div>
        )}
      </section>
    );
  }

  if (invite) {
    const Icon = CHALLENGE_ICONS[invite.kind] ?? Trophy;
    const upcoming = challengePhase(invite, today) === 'upcoming';
    return (
      <Link
        to={`/member/challenges/${invite.id}`} {...warmOnIntent('/member/challenges/:id')}
        aria-label={`${invite.title}: see the challenge`}
        className="group flex items-center gap-4 rounded-xl border border-tide/40 bg-highlight p-4 text-highlight-foreground transition-[transform,border-color] hover:-translate-y-0.5 hover:border-tide active:scale-[0.99] sm:p-5"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-card"><Icon className="h-6 w-6" aria-hidden /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.12em]">{upcoming ? 'New challenge' : 'Challenge open now'} · {eligible ? 'free for members' : 'a member perk'}</span>
          <span className="mt-0.5 line-clamp-2 font-hero text-xl uppercase leading-tight">{invite.title}</span>
          <span className="mt-0.5 block text-sm">{formatChallengeDates(invite)} · {invite.participants > 0 ? `${formatAmount(invite.participants)} taking part` : 'be the first in'}</span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    );
  }
  return null;
}
