import { Link } from 'react-router-dom';
import { ChevronRight, Medal, Users } from 'lucide-react';
import { cn } from '@/lib/utils';
import { warmOnIntent } from '@/lib/portalScreens';
import { amountWithUnit, challengePace, formatAmount, formatChallengeDates, paceSentence, phaseLabel, type Challenge } from '@/lib/challenges';
import { CHALLENGE_ICONS } from './kinds';

/** One challenge in a list: what it is, where it stands and, once joined, the member's own progress. */
export function ChallengeCard({ challenge, today }: { challenge: Challenge; today: string }) {
  const Icon = CHALLENGE_ICONS[challenge.kind] ?? CHALLENGE_ICONS.custom;
  const pace = challengePace(challenge, challenge.me, today);
  const joined = Boolean(challenge.me);
  const finished = pace.status === 'finished';
  const href = `/member/challenges/${challenge.id}`;

  return (
    <Link
      to={href}
      {...warmOnIntent('/member/challenges/:id')}
      className="group block rounded-xl border bg-card p-4 text-foreground shadow-card transition-[transform,border-color] hover:-translate-y-0.5 hover:border-tide/60 active:scale-[0.99] sm:p-5"
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', finished ? 'bg-accent text-accent-foreground' : 'bg-highlight text-highlight-foreground')}>
          {finished ? <Medal className="h-5 w-5" aria-hidden /> : <Icon className="h-5 w-5" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="app-kicker">{phaseLabel(challenge, pace)}</p>
          <h3 className="mt-0.5 font-hero text-xl uppercase leading-tight">{challenge.title}</h3>
          {challenge.tagline && !joined && <p className="mt-1 text-sm text-muted-foreground">{challenge.tagline}</p>}
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <span>{formatChallengeDates(challenge)}</span>
            <span>{amountWithUnit(challenge, challenge.target)}</span>
            <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5" aria-hidden />{challenge.participants === 0 ? 'Be the first in' : `${formatAmount(challenge.participants)} taking part`}</span>
          </p>
        </div>
        <ChevronRight className="mt-1 h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden />
      </div>
      {joined && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <p className="font-semibold"><span className="font-hero text-lg">{formatAmount(pace.total, challenge.decimals)}</span> <span className="text-muted-foreground">of {amountWithUnit(challenge, challenge.target)}</span></p>
            <p className="tabular-nums text-muted-foreground">{Math.floor(pace.percent)}%</p>
          </div>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
            <div className={cn('h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none', finished ? 'bg-accent' : 'bg-primary')} style={{ width: `${pace.percent}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{paceSentence(challenge, pace)}</p>
        </div>
      )}
    </Link>
  );
}
