import { useMemo } from 'react';
import { cn } from '@/lib/utils';
import { countSteps, shortDuration, type ProgramContent } from '@/lib/workoutProgram';
import { buildTimeline, estimateSeconds, stepOutline } from '@/lib/workoutTimeline';

interface SessionOutlineProps {
  content: ProgramContent;
  /** Step currently on the screen (remote and display). */
  activeStepId?: string | null;
  /** Jump to the first segment of a step (remote only). */
  onJump?: (firstIndex: number) => void;
  /** White-on-dark styling for floor mode. */
  dark?: boolean;
  className?: string;
  /** Builder only: flip a ladder between coach-led and self-paced from the preview. */
  onTogglePacing?: (stepId: string) => void;
}

/** The whole session at a glance: blocks, movements, doses and how long each part takes. */
export function SessionOutline({ content, activeStepId, onJump, dark, className, onTogglePacing }: SessionOutlineProps) {
  const { outline, total } = useMemo(() => {
    const steps = stepOutline(buildTimeline(content));
    return { outline: new Map(steps.map(step => [step.stepId, step])), total: estimateSeconds(content) };
  }, [content]);
  const muted = dark ? 'text-white/60' : 'text-muted-foreground';
  const movements = countSteps(content);

  return (
    <div className={cn('space-y-4', className)}>
      <p className={cn('text-sm', muted)}>
        <span className={cn('font-semibold', dark ? 'text-white' : 'text-foreground')}>About {shortDuration(Math.max(60, Math.round(total / 60) * 60))}</span>
        {' · '}{movements} movement{movements === 1 ? '' : 's'}
      </p>
      <ol className="space-y-4">
        {content.blocks.map((block, blockIndex) => (
          <li key={block.id}>
            <p className={cn('font-hero text-xs uppercase tracking-[0.14em]', dark ? 'text-drake-gold' : 'text-link')}>
              {blockIndex + 1}. {block.title || 'Untitled block'}
            </p>
            {block.steps.length === 0 ? (
              <p className={cn('mt-1 text-sm italic', muted)}>No movements yet</p>
            ) : (
              <ul className="mt-1.5 space-y-1">
                {block.steps.map(step => {
                  const entry = outline.get(step.id);
                  const active = step.id === activeStepId;
                  const row = (
                    <>
                      <span className="min-w-0 flex-1">
                        <span className={cn('block truncate text-sm font-medium', !step.name.trim() && 'italic', dark ? 'text-white' : 'text-foreground')}>
                          {step.name.trim() || 'Unnamed movement'}
                        </span>
                        {entry?.dose && <span className={cn('block truncate text-xs', muted)}>{entry.dose}</span>}
                      </span>
                      <span className={cn('shrink-0 text-xs tabular-nums', muted)}>{entry?.seconds == null ? 'open' : shortDuration(entry.seconds)}</span>
                    </>
                  );
                  const rowClass = cn(
                    'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left',
                    active && (dark ? 'bg-white/10 ring-1 ring-drake-gold' : 'bg-primary/5 ring-1 ring-primary/30'),
                  );
                  const pacing = step.mode === 'ladder' && (
                    <button type="button" disabled={!onTogglePacing} onClick={() => onTogglePacing?.(step.id)}
                      aria-label={onTogglePacing ? `${step.name || 'Movement'}: ${step.capSeconds ? 'self-paced' : 'coach-led'}. Switch to ${step.capSeconds ? 'coach-led' : 'self-paced'}` : undefined}
                      className={cn('ml-2.5 mt-0.5 inline-flex min-h-7 items-center rounded-full border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                        dark ? 'border-white/20 text-white/70' : 'border-border text-muted-foreground', onTogglePacing && 'hover:bg-muted')}>
                      {step.capSeconds ? `Self-paced · ${shortDuration(step.capSeconds)} cap` : 'Coach-led · round by round'}
                      {onTogglePacing && <span className="ml-1.5 text-link">Switch</span>}
                    </button>
                  );
                  return (
                    <li key={step.id}>
                      {onJump && entry ? (
                        <button type="button" onClick={() => onJump(entry.firstIndex)} aria-current={active ? 'step' : undefined}
                          className={cn(rowClass, 'min-h-11 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-drake-gold', dark ? 'hover:bg-white/5' : 'hover:bg-muted')}>
                          {row}
                        </button>
                      ) : <div className={rowClass} aria-current={active ? 'step' : undefined}>{row}</div>}
                      {pacing}
                    </li>
                  );
                })}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
