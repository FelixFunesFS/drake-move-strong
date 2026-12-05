import { useEffect, useState, type FormEvent } from 'react';
import { MessageSquarePlus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { InfoTip } from '@/components/ui/info-tip';
import { cn } from '@/lib/utils';
import { useChallengeActions } from '@/hooks/useChallenges';
import { addDaysToKey } from '@/lib/studioTime';
import { LOG_GRACE_DAYS, amountWithUnit, daysBetween, formatAmount, formatChallengeDay, formatChallengeWeekday, logProblem, logWindow, parseAmount, type Challenge } from '@/lib/challenges';

interface LogPanelProps {
  challenge: Challenge;
  today: string;
  /** Totals already logged per day, so the daily limit can be checked before sending. */
  days: Record<string, number>;
}

/** One tap on a quick amount logs it. Typed amounts, another day and a note are all optional. */
export function LogPanel({ challenge, today, days }: LogPanelProps) {
  const { log } = useChallengeActions();
  const window = logWindow(challenge, today);
  const [day, setDay] = useState(window?.last ?? today);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState('');
  const [noteOpen, setNoteOpen] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // A new studio day, or a challenge that just ended, moves the default to the newest open day.
  useEffect(() => { if (window && (day < window.first || day > window.last)) setDay(window.last); }, [window?.first, window?.last]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!window) return null;
  const dayTotal = days[day] ?? 0;
  const yesterday = addDaysToKey(window.last, -1);
  const afterEnd = today > challenge.ends_on;
  const dayName = day === today ? 'today' : day === addDaysToKey(today, -1) ? 'yesterday' : formatChallengeWeekday(day);
  const left = Math.max(0, Math.round((challenge.max_per_day - dayTotal) * 100) / 100);
  // Challenge days before yesterday, newest first, for entries someone forgot to log.
  const earlier = Array.from({ length: Math.max(0, daysBetween(window.first, yesterday)) }, (_, index) => addDaysToKey(yesterday, -index - 1));

  const send = (amount: number | null) => {
    const refusal = logProblem(challenge, today, day, amount, dayTotal);
    setProblem(refusal);
    if (refusal || amount === null) return;
    log.mutate({ challenge, amount, day, note }, { onSuccess: () => { setTyped(''); setNote(''); setNoteOpen(false); } });
  };
  const submit = (event: FormEvent) => { event.preventDefault(); send(parseAmount(typed, challenge.decimals)); };
  const dayButton = (value: string, label: string) => (
    <button
      key={value} type="button" role="radio" aria-checked={day === value} onClick={() => { setDay(value); setProblem(null); }}
      className={cn('min-h-10 rounded-full border px-3.5 text-sm font-medium transition-colors', day === value ? 'border-transparent bg-highlight text-highlight-foreground' : 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground')}
    >{label}</button>
  );

  return (
    <section aria-labelledby="log-heading" className="rounded-xl border bg-card p-4 text-foreground shadow-card sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="log-heading" className="app-kicker">Log your {challenge.unit_many}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {dayTotal > 0 ? <><strong className="font-semibold text-foreground">{amountWithUnit(challenge, dayTotal)}</strong> logged {dayName}</> : <>Nothing logged {dayName} yet</>}
          </p>
        </div>
        <InfoTip side="left" label="How logging works" tip={`Count what you did, in class or on your own. One tap adds a quick amount; Undo appears right after. Up to ${amountWithUnit(challenge, challenge.max_per_day)} a day.`} />
      </div>

      {afterEnd && (
        <p role="status" className="mt-3 rounded-lg bg-muted p-3 text-sm">
          The challenge ended {formatChallengeDay(challenge.ends_on)}. You can add missed entries until {formatChallengeDay(addDaysToKey(challenge.ends_on, LOG_GRACE_DAYS))}.
        </p>
      )}

      {challenge.quick_add.length > 0 && (
        <div className="mt-4 grid gap-2" style={{ gridTemplateColumns: `repeat(${challenge.quick_add.length}, minmax(0, 1fr))` }}>
          {challenge.quick_add.map(amount => (
            <Button
              key={amount} type="button" variant="outline" disabled={log.isPending || amount > left}
              title={amount > left ? `Over the daily limit of ${amountWithUnit(challenge, challenge.max_per_day)}` : undefined}
              aria-label={`Add ${amountWithUnit(challenge, amount)} for ${dayName}`}
              onClick={() => send(amount)}
              className="h-14 gap-1 border-tide/40 font-hero text-xl normal-case tracking-normal hover:border-tide hover:bg-highlight hover:text-highlight-foreground"
            ><Plus className="h-4 w-4" aria-hidden />{formatAmount(amount, challenge.decimals)}</Button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="mt-3 flex gap-2" noValidate>
        <label htmlFor="challenge-amount" className="sr-only">Another amount of {challenge.unit_many}</label>
        <Input
          id="challenge-amount" value={typed} onChange={event => { setTyped(event.target.value); setProblem(null); }}
          inputMode={challenge.decimals > 0 ? 'decimal' : 'numeric'} autoComplete="off" enterKeyHint="done"
          placeholder={`Other amount of ${challenge.unit_many}`} aria-invalid={Boolean(problem)} aria-describedby={problem ? 'challenge-amount-problem' : undefined}
          className="h-12 min-w-0 flex-1 text-base"
        />
        <Button type="submit" variant="gold" disabled={log.isPending} className="h-12 px-6">{log.isPending ? 'Saving…' : 'Log'}</Button>
      </form>
      {problem && <p id="challenge-amount-problem" role="alert" className="mt-2 text-sm text-destructive">{problem}</p>}

      <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-4">
        <div role="radiogroup" aria-label="Day this counts for" className="flex flex-wrap items-center gap-2">
          {dayButton(window.last, afterEnd ? `Last day · ${formatChallengeDay(window.last)}` : 'Today')}
          {yesterday >= window.first && dayButton(yesterday, afterEnd ? formatChallengeDay(yesterday) : 'Yesterday')}
        </div>
        {earlier.length > 0 && (
          <>
            <label htmlFor="challenge-day" className="sr-only">Pick an earlier day</label>
            <select
              id="challenge-day" value={earlier.includes(day) ? day : ''}
              onChange={event => { if (event.target.value) { setDay(event.target.value); setProblem(null); } }}
              className={cn('min-h-10 max-w-[11rem] rounded-full border px-3 text-sm font-medium transition-colors', earlier.includes(day) ? 'border-transparent bg-highlight text-highlight-foreground' : 'bg-card text-muted-foreground hover:bg-muted hover:text-foreground')}
            >
              <option value="">Earlier day…</option>
              {earlier.map(key => <option key={key} value={key}>{formatChallengeWeekday(key)}</option>)}
            </select>
          </>
        )}
        <Button type="button" variant="ghost" size="sm" aria-expanded={noteOpen} onClick={() => setNoteOpen(open => !open)} className="ml-auto min-h-10 text-muted-foreground normal-case tracking-normal">
          <MessageSquarePlus className="h-4 w-4" aria-hidden />{noteOpen ? 'Hide note' : 'Add a note'}
        </Button>
      </div>
      {noteOpen && (
        <div className="mt-2">
          <label htmlFor="challenge-note" className="sr-only">Note for this entry</label>
          <Input id="challenge-note" value={note} onChange={event => setNote(event.target.value)} maxLength={200} placeholder="Optional: 24 kg, after class, trail ruck…" className="h-11" />
          <p className="mt-1 text-xs text-muted-foreground">Saved with your next entry. Only you and the studio owner can read it.</p>
        </div>
      )}
    </section>
  );
}
