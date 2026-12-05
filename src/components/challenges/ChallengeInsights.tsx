import { Check, Flame } from 'lucide-react';
import { cn } from '@/lib/utils';
import { addDaysToKey } from '@/lib/studioTime';
import { MILESTONES, amountWithUnit, challengeStreak, daysBetween, formatAmount, formatChallengeDay, formatChallengeWeekday, type Challenge, type ChallengePace } from '@/lib/challenges';

/** The four quarter marks, so the next small win is always in sight. */
export function Milestones({ challenge, total }: { challenge: Challenge; total: number }) {
  return (
    <section aria-labelledby="milestones-heading" className="rounded-xl border bg-card p-4 text-foreground sm:p-5">
      <h2 id="milestones-heading" className="app-kicker">Milestones</h2>
      <ol className="mt-4 grid grid-cols-4">
        {MILESTONES.map((mark, index) => {
          const amount = challenge.target * mark;
          const reached = total >= amount;
          const previous = index === 0 ? 0 : challenge.target * MILESTONES[index - 1];
          const fill = Math.min(100, Math.max(0, ((total - previous) / (amount - previous)) * 100));
          return (
            <li key={mark} className="relative flex flex-col items-center text-center">
              <span aria-hidden className={cn('absolute top-4 h-1 overflow-hidden bg-muted', index === 0 ? 'left-0 right-1/2 rounded-l-full' : 'right-1/2 w-full')}>
                <span className="block h-full bg-primary transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${fill}%` }} />
              </span>
              <span className={cn('relative z-[1] flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-semibold', reached ? (mark === 1 ? 'border-accent bg-accent text-accent-foreground' : 'border-primary bg-primary text-primary-foreground') : 'border-border bg-card text-muted-foreground')}>
                {reached ? <Check className="h-4 w-4" aria-hidden /> : <span className="text-[10px]">{mark * 100}%</span>}
              </span>
              <span className={cn('mt-2 text-sm font-semibold tabular-nums', !reached && 'text-muted-foreground')}>{formatAmount(amount, challenge.decimals)}</span>
              <span className="text-xs text-muted-foreground">{reached ? 'Reached' : mark === 1 ? 'Goal' : <span className="sr-only">not reached yet</span>}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const MAX_BARS = 31;

/** One bar per challenge day: shows consistency at a glance, with the even daily pace as a line. */
export function DailyBars({ challenge, pace, days, today }: { challenge: Challenge; pace: ChallengePace; days: Record<string, number>; today: string }) {
  const last = today < challenge.ends_on ? today : challenge.ends_on;
  if (last < challenge.starts_on) return null;
  const elapsed = daysBetween(challenge.starts_on, last) + 1;
  const count = Math.min(elapsed, MAX_BARS);
  const keys = Array.from({ length: count }, (_, index) => addDaysToKey(last, index - count + 1));
  const values = keys.map(key => days[key] ?? 0);
  const logged = Object.values(days).filter(value => value > 0).length;
  const best = Math.max(0, ...Object.values(days));
  const scale = Math.max(best, pace.dailyTarget) || 1;
  const streak = challengeStreak(days, today, challenge.starts_on);
  const summary = `Logged on ${logged} of ${elapsed} ${elapsed === 1 ? 'day' : 'days'}${best > 0 ? `; best day ${amountWithUnit(challenge, best)}` : ''}.`;

  return (
    <section aria-labelledby="days-heading" className="rounded-xl border bg-card p-4 text-foreground sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="days-heading" className="app-kicker">Your days</h2>
          <p className="mt-1 text-sm text-muted-foreground">{summary}</p>
        </div>
        {streak > 1 && <p className="inline-flex items-center gap-1.5 rounded-full bg-highlight px-3 py-1 text-sm font-semibold text-highlight-foreground"><Flame className="h-4 w-4" aria-hidden />{streak} days in a row</p>}
      </div>
      <div role="img" aria-label={`${summary} The line marks the even pace of ${amountWithUnit(challenge, pace.dailyTarget)} a day.`} className="relative mt-5 h-28">
        <div className="absolute inset-x-0 border-t border-dashed border-tide" style={{ bottom: `${(pace.dailyTarget / scale) * 100}%` }}>
          <span className="absolute -top-5 right-0 rounded bg-card px-1 text-[11px] font-medium text-muted-foreground">{formatAmount(pace.dailyTarget, challenge.decimals)} a day</span>
        </div>
        <div className="flex h-full items-end gap-[3px]">
          {values.map((value, index) => (
            <div key={keys[index]} title={`${formatChallengeWeekday(keys[index])}: ${amountWithUnit(challenge, value)}`} className="flex h-full min-w-0 flex-1 items-end">
              <div
                className={cn('w-full rounded-t-sm transition-[height] duration-500 motion-reduce:transition-none', value === 0 ? 'bg-muted' : value >= pace.dailyTarget ? 'bg-primary' : 'bg-tide/70', keys[index] === today && 'ring-1 ring-foreground/40 ring-offset-1 ring-offset-card')}
                style={{ height: value === 0 ? 3 : `${Math.max(6, (value / scale) * 100)}%` }}
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>{formatChallengeDay(keys[0])}</span>
        <span>{last === today ? 'Today' : formatChallengeDay(last)}</span>
      </div>
    </section>
  );
}
