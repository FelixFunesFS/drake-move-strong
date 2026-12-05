import { EyeOff, Medal, Users } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { InfoTip } from '@/components/ui/info-tip';
import { cn } from '@/lib/utils';
import { useChallengeActions } from '@/hooks/useChallenges';
import { amountWithUnit, formatAmount, type BoardRow, type Challenge } from '@/lib/challenges';

interface ChallengeBoardProps {
  challenge: Challenge;
  /** Null when the owner turned names off or the viewer is not a member; the studio numbers still show. */
  board: BoardRow[] | null;
}

/** What the whole studio has done together, then the members who chose to be named. */
export function ChallengeBoard({ challenge, board }: ChallengeBoardProps) {
  const { setBoard } = useChallengeActions();
  const me = challenge.me;
  const top = Math.max(challenge.target, ...(board ?? []).map(row => row.total));
  const named = (board ?? []).filter(row => !row.hidden || row.me);

  return (
    <section aria-labelledby="board-heading" className="rounded-xl border bg-card text-foreground">
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id="board-heading" className="app-kicker">Studio board</h2>
          <InfoTip side="left" label="About the studio board" tip="Everyone's work counts toward the studio total. Names show first name and last initial, only for members who chose to appear, and only to members and coaches." />
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center sm:gap-3">
          {[
            { label: 'Studio total', value: formatAmount(challenge.studio_total, challenge.decimals), hint: challenge.unit_many },
            { label: 'Taking part', value: formatAmount(challenge.participants), hint: challenge.participants === 1 ? 'member' : 'members' },
            { label: 'Finishers', value: formatAmount(challenge.finishers), hint: 'so far' },
          ].map(stat => (
            <div key={stat.label} className="rounded-lg bg-surface-2 px-2 py-3">
              <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{stat.label}</dt>
              <dd className="mt-0.5 truncate font-hero text-2xl leading-tight">{stat.value}</dd>
              <dd className="truncate text-xs text-muted-foreground">{stat.hint}</dd>
            </div>
          ))}
        </dl>
      </div>

      {board && named.length > 0 && (
        <ol className="divide-y divide-border border-t">
          {named.map(row => (
            <li key={`${row.place}-${row.name}-${row.me}`} className={cn('relative flex items-center gap-3 px-4 py-3 sm:px-5', row.me && 'bg-highlight text-highlight-foreground')}>
              <span className="w-7 shrink-0 text-center font-hero text-lg tabular-nums" aria-label={`Place ${row.place}`}>{row.place}</span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 truncate text-sm font-semibold">
                  <span className="truncate">{row.me ? 'You' : row.name}</span>
                  {row.finished && <Medal className="h-4 w-4 shrink-0 text-focal-strong" aria-label="Finished" />}
                  {row.me && row.hidden && <span className="inline-flex shrink-0 items-center gap-1 text-xs font-normal"><EyeOff className="h-3.5 w-3.5" aria-hidden />only you see this</span>}
                </p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-foreground/10" aria-hidden>
                  <div className={cn('h-full rounded-full', row.finished ? 'bg-accent' : 'bg-primary')} style={{ width: `${Math.max(2, (row.total / top) * 100)}%` }} />
                </div>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums">{formatAmount(row.total, challenge.decimals)}</span>
            </li>
          ))}
        </ol>
      )}
      {board && named.length === 0 && (
        <p className="flex items-center gap-2 border-t px-4 py-4 text-sm text-muted-foreground sm:px-5"><Users className="h-4 w-4 shrink-0" aria-hidden />No names on the board yet. Join and log your first {challenge.unit_many} to lead it.</p>
      )}
      {!board && challenge.show_board && (
        <p className="border-t px-4 py-4 text-sm text-muted-foreground sm:px-5">Member names appear here once you have a membership.</p>
      )}

      {me && challenge.show_board && (
        <div className="flex items-center justify-between gap-4 border-t px-4 py-3 sm:px-5">
          <label htmlFor="board-switch" className="text-sm">
            <span className="font-medium">Show my name on the board</span>
            <span className="block text-xs text-muted-foreground">Your {amountWithUnit(challenge, me.total)} count toward the studio total either way.</span>
          </label>
          <Switch id="board-switch" checked={me.on_board} disabled={setBoard.isPending} onCheckedChange={onBoard => setBoard.mutate({ challengeId: challenge.id, onBoard })} />
        </div>
      )}
    </section>
  );
}
