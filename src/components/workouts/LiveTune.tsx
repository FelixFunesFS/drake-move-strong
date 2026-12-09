import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { tuneOptions, tuneStep, type TuneCount, type TuneField } from '@/lib/liveTune';
import { cn } from '@/lib/utils';
import type { ProgramStep } from '@/lib/workoutProgram';
import type { Segment } from '@/lib/workoutTimeline';

interface Props {
  step: ProgramStep | null;
  segment: Segment | null;
  disabled: boolean;
  pendingAction: string | null;
  onTune: (stepId: string, field: TuneField, value: number) => void;
  variant?: 'phone' | 'tv';
  className?: string;
}

const show = (option: TuneCount) => (option.field === 'capSeconds' ? `${Math.round(option.value / 60)} min` : String(option.value));

/** +/- steppers for the movement on screen: a minute on the cap, a round or set either way. */
export function LiveTune({ step, segment, disabled, pendingAction, onTune, variant = 'phone', className }: Props) {
  const { cap, count, reps } = tuneOptions(step, segment);
  const options = [cap, count, reps].filter(Boolean) as TuneCount[];
  if (!step || options.length === 0) return null;
  const tv = variant === 'tv';
  return (
    <div className={cn(tv ? 'flex flex-wrap items-center gap-2' : 'grid gap-2', !tv && options.length > 1 && 'sm:grid-cols-2', className)} role="group" aria-label="Adjust this movement">
      {options.map(option => {
        const less = tuneStep(option, -1);
        const more = tuneStep(option, 1);
        const busy = pendingAction === `tune-${option.field}`;
        const unit = option.field === 'capSeconds' ? '1 minute' : option.field === 'reps' ? '1 target rep' : `1 ${option.label.toLowerCase().replace(/s$/, '')}`;
        return (
          <div key={option.field} aria-busy={busy} className={cn('flex min-w-0 items-center gap-1 rounded-lg bg-surface-2', tv ? 'p-1' : 'p-1.5')}>
            <Button type="button" variant="ghost" size="icon" className={cn('shrink-0 rounded-lg', tv ? 'h-11 w-11' : 'h-12 w-12')}
              disabled={disabled || less == null} onClick={() => less != null && onTune(step.id, option.field, less)} aria-label={`Remove ${unit}`}>
              <Minus aria-hidden />
            </Button>
            <p className="min-w-0 flex-1 px-1 text-center leading-tight" aria-live="polite">
              <span className="block whitespace-nowrap text-xs text-muted-foreground">{option.label}</span>
              <span className="font-semibold tabular-nums">{show(option)}</span>
            </p>
            <Button type="button" variant="ghost" size="icon" className={cn('shrink-0 rounded-lg', tv ? 'h-11 w-11' : 'h-12 w-12')}
              disabled={disabled || more == null} onClick={() => more != null && onTune(step.id, option.field, more)} aria-label={`Add ${unit}`}>
              <Plus aria-hidden />
            </Button>
          </div>
        );
      })}
    </div>
  );
}
