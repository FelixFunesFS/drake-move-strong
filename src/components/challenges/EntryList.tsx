import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatStudio } from '@/lib/studioTime';
import { amountWithUnit, formatAmount, formatChallengeWeekday, type Challenge, type ChallengeEntry } from '@/lib/challenges';

interface EntryListProps {
  challenge: Challenge;
  entries: ChallengeEntry[];
  today: string;
  /** False once the challenge has closed: entries are final. */
  editable: boolean;
  busyId?: string | null;
  onRemove: (entryId: string) => void;
}

/** Every entry, newest day first. Removing one takes two taps so a slip of the thumb costs nothing. */
export function EntryList({ challenge, entries, today, editable, busyId, onRemove }: EntryListProps) {
  const [confirming, setConfirming] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  if (entries.length === 0) return null;

  const visible = showAll ? entries : entries.slice(0, 12);
  const groups = visible.reduce<{ day: string; items: ChallengeEntry[] }[]>((list, entry) => {
    const group = list[list.length - 1];
    if (group?.day === entry.day) group.items.push(entry); else list.push({ day: entry.day, items: [entry] });
    return list;
  }, []);

  return (
    <section aria-labelledby="entries-heading" className="rounded-xl border bg-card text-foreground">
      <h2 id="entries-heading" className="app-kicker px-4 pt-4 sm:px-5 sm:pt-5">Your entries</h2>
      <div className="mt-2 divide-y divide-border">
        {groups.map(group => (
          <div key={group.day} className="px-4 py-3 sm:px-5">
            <p className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">{group.day === today ? 'Today' : formatChallengeWeekday(group.day)}</span>
              <span className="tabular-nums text-muted-foreground">{amountWithUnit(challenge, group.items.reduce((sum, entry) => sum + entry.amount, 0))}</span>
            </p>
            <ul className="mt-1">
              {group.items.map(entry => (
                <li key={entry.id} className="flex min-h-11 items-center gap-3 text-sm">
                  <span className="w-20 shrink-0 font-medium tabular-nums">+{formatAmount(entry.amount, challenge.decimals)}</span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{entry.note || `Added ${formatStudio(entry.at, { hour: 'numeric', minute: '2-digit' })}`}</span>
                  {editable && (confirming === entry.id ? (
                    <span className="flex shrink-0 items-center gap-1">
                      <Button size="sm" variant="destructive" disabled={busyId === entry.id} onClick={() => { onRemove(entry.id); setConfirming(null); }} className="normal-case tracking-normal">Remove</Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirming(null)} className="normal-case tracking-normal">Keep</Button>
                    </span>
                  ) : (
                    <Button size="icon" variant="ghost" aria-label={`Remove the entry of ${amountWithUnit(challenge, entry.amount)}`} title="Remove this entry" disabled={busyId === entry.id} onClick={() => setConfirming(entry.id)} className="shrink-0 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {entries.length > 12 && (
        <div className="border-t p-2 text-center">
          <Button variant="link" onClick={() => setShowAll(all => !all)} className="normal-case tracking-normal text-link">{showAll ? 'Show fewer' : `Show all ${entries.length} entries`}</Button>
        </div>
      )}
    </section>
  );
}
