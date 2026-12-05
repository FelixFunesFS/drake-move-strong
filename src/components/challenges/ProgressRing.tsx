import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ProgressRingProps {
  /** Share of the goal done, 0 to 100. */
  percent: number;
  /** Where an even pace would be by tonight; drawn as a dot outside the ring. */
  pacePercent?: number | null;
  size?: number;
  stroke?: number;
  finished?: boolean;
  /** Read out in place of the drawing. */
  label: string;
  className?: string;
  children?: ReactNode;
}

/** Progress drawn in the surrounding text colour, so it works on a card and on the teal panel alike. */
export function ProgressRing({ percent, pacePercent, size = 176, stroke = 12, finished, label, className, children }: ProgressRingProps) {
  const shown = Math.min(100, Math.max(0, percent));
  const gutter = pacePercent == null ? 0 : 9;
  const center = size / 2;
  const radius = (size - stroke) / 2 - gutter;
  const length = 2 * Math.PI * radius;
  const angle = ((pacePercent ?? 0) / 100) * 2 * Math.PI;
  const dot = radius + stroke / 2 + 5;

  return (
    <div role="img" aria-label={label} className={cn('relative shrink-0', className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="-rotate-90">
        <circle cx={center} cy={center} r={radius} fill="none" stroke="currentColor" strokeOpacity={0.16} strokeWidth={stroke} />
        {shown > 0 && (
          <circle
            cx={center} cy={center} r={radius} fill="none" strokeWidth={stroke} strokeLinecap="round"
            stroke={finished ? 'hsl(var(--accent))' : 'currentColor'}
            strokeDasharray={length} strokeDashoffset={length * (1 - shown / 100)}
            className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
          />
        )}
        {pacePercent != null && pacePercent > 0 && pacePercent < 100 && !finished && (
          <circle cx={center + dot * Math.cos(angle)} cy={center + dot * Math.sin(angle)} r={3.5} fill="currentColor" fillOpacity={0.75} />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center">{children}</div>
    </div>
  );
}
