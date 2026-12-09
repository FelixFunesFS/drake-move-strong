import { Award, HeartPulse, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type { RosterFlags } from '@/hooks/useRosterFlags';
import { cn } from '@/lib/utils';

/** At-a-glance roster heads-up on a class: first-timers, health notes and milestones. Renders nothing when there is nothing to know. */
export function RosterFlagChips({ flags, className }: { flags?: RosterFlags; className?: string }) {
  if (!flags || flags.firstTimers + flags.healthNotes + flags.milestones === 0) return null;
  return (
    <ul aria-label="Roster heads-up" className={cn('flex flex-wrap gap-1.5', className)}>
      {flags.firstTimers > 0 && <li><Badge variant="warning" className="gap-1"><Sparkles className="h-3 w-3" aria-hidden />{flags.firstTimers} first {flags.firstTimers === 1 ? 'class' : 'classes'}</Badge></li>}
      {flags.healthNotes > 0 && <li><Badge variant="danger" className="gap-1"><HeartPulse className="h-3 w-3" aria-hidden />{flags.healthNotes} health {flags.healthNotes === 1 ? 'note' : 'notes'}</Badge></li>}
      {flags.milestones > 0 && <li><Badge variant="success" className="gap-1"><Award className="h-3 w-3" aria-hidden />{flags.milestones} {flags.milestones === 1 ? 'milestone' : 'milestones'}</Badge></li>}
    </ul>
  );
}
