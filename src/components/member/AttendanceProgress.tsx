import { Award, Flame } from 'lucide-react';
import { useAttendance } from '@/hooks/useAttendance';
import { streakLabel } from '@/lib/milestones';
import { cn } from '@/lib/utils';

const classes = (count: number) => `${count} ${count === 1 ? 'class' : 'classes'}`;

/** A member's quiet progress: classes attended, weeks in a row and the next milestone. Hidden until the first class. */
export function AttendanceProgress({ className }: { className?: string }) {
  const { data } = useAttendance();
  if (!data || data.attended === 0) return null;
  const { attended, streak, celebrating, next, remaining, percent } = data;
  const headline = celebrating ? `Class ${attended}: milestone reached`
    : streak >= 2 ? streakLabel(streak)
    : data.thisMonth > 0 ? `${classes(data.thisMonth)} this month` : 'Ready for your next class';
  const detail = celebrating ? `That's ${attended} classes of showing up. Next up: class ${next}.`
    : streak >= 2 && !data.attendedThisWeek ? `A class this week makes it ${streak + 1}.`
    : `${remaining} more to class ${next}`;
  const Icon = celebrating ? Award : Flame;

  return (
    <section aria-label="Your progress" className={cn('rounded-xl border bg-card p-4 text-left text-foreground', celebrating && 'border-accent/60', className)}>
      <div className="flex items-center gap-3">
        <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', celebrating ? 'bg-accent text-accent-foreground ring-4 ring-accent/25 motion-safe:animate-scale-in' : 'bg-highlight text-highlight-foreground')}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-balance font-semibold leading-snug">{headline}</p>
          <p className="text-sm text-muted-foreground">{detail}</p>
        </div>
        <p className="shrink-0 text-right leading-none">
          <span className="font-hero text-3xl tabular-nums">{attended}</span>
          <span className="mt-1 block text-xs text-muted-foreground">{attended === 1 ? 'class' : 'classes'}</span>
        </p>
      </div>
      <div role="progressbar" aria-label={`Progress to class ${next}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-tide transition-[width] duration-500 motion-reduce:transition-none" style={{ width: `${Math.max(percent, 4)}%` }} />
      </div>
    </section>
  );
}
