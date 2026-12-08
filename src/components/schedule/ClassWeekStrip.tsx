import type { useClassDate } from '@/hooks/useClassDate';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WithTip } from '@/components/ui/info-tip';
import { addDaysToKey, formatStudio, studioToUtc } from '@/lib/studioTime';
import { cn } from '@/lib/utils';


type Props = ReturnType<typeof useClassDate> & { minDate?: string; maxDate?: string; counts?: Record<string, number>; loading?: boolean };
export function ClassWeekStrip({ date, weekStart, today, selectDate, goToday, shiftWeek, minDate, maxDate, counts, loading }: Props) {
  const days = Array.from({ length: 7 }, (_, index) => addDaysToKey(weekStart, index));
  const label = (key: string, options: Intl.DateTimeFormatOptions) => formatStudio(studioToUtc(key, '12:00'), options);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-heading text-sm font-semibold" aria-live="polite">{label(weekStart, { month: 'short', day: 'numeric' })} – {label(days[6], { month: 'short', day: 'numeric', year: 'numeric' })}</p>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="ghost" className="h-11 px-2 text-xs normal-case tracking-normal" onClick={goToday} disabled={date === today && weekStart === today}>Today</Button>
          <WithTip tip="Previous week"><Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Previous week" disabled={Boolean(minDate && weekStart <= minDate)} onClick={() => shiftWeek(-1)}><ChevronLeft /></Button></WithTip>
          <WithTip tip="Next week"><Button variant="ghost" size="icon" className="h-11 w-11" aria-label="Next week" disabled={Boolean(maxDate && days[6] >= maxDate)} onClick={() => shiftWeek(1)}><ChevronRight /></Button></WithTip>
        </div>
      </div>
      <div role="group" aria-label="Class dates" className="grid grid-cols-7 gap-1 sm:gap-2">
        {days.map(key => {
          const count = counts?.[key] ?? 0;
          return <Button key={key} variant="ghost" disabled={Boolean((minDate && key < minDate) || (maxDate && key > maxDate))} onClick={() => selectDate(key)} aria-pressed={key === date} aria-current={key === today ? 'date' : undefined} aria-label={`${label(key, { weekday: 'long', month: 'long', day: 'numeric' })}${key === today ? ', today' : ''}${loading ? '' : `, ${count} classes`}`} className={cn('h-20 min-w-0 flex-col gap-1 rounded-lg border border-transparent px-0 py-2 normal-case tracking-normal', key === date ? 'border-primary/30 bg-highlight text-highlight-foreground' : 'bg-muted/50 text-muted-foreground', key === today && key !== date && 'border-border')}>
            <span className="text-[10px] font-medium sm:text-xs">{label(key, { weekday: 'short' })}</span>
            <span className="font-hero text-xl leading-none">{label(key, { day: 'numeric' })}</span>
            <span aria-hidden className={cn('h-1 w-1 rounded-full', !loading && count > 0 ? 'bg-current' : 'invisible')} />
          </Button>;
        })}
      </div>
    </div>
  );
}
