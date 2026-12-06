/** Shared pieces of the Studio Display and its phone remote: a complex's movement order and the full progression strip. */
import { cn } from '@/lib/utils';
import type { Rail } from '@/lib/workoutTimeline';

type Variant = 'screen' | 'phone';

/** Type on the studio TV scales with its 16:9 frame (`--u`, set by the display); the phone remote uses fixed sizes. */
const scaled = (units: number, floor: string) => ({ fontSize: `max(${floor}, calc(var(--u) * ${units}))` });
const SHORT_NAME: Record<Rail['name'], string> = { Rung: 'Rung', Minute: 'Min', Interval: 'No.' };

/** A complex: its movements in the order they are done, back to back. */
export function ComplexFlow({ parts, variant }: { parts: string[]; variant: Variant }) {
  if (parts.length === 0) return null;
  const screen = variant === 'screen';
  return (
    <p className={cn('flex max-w-full flex-wrap items-center justify-center font-heading font-semibold text-white', screen ? 'gap-x-[calc(var(--u)*0.9)] gap-y-1' : 'gap-x-2 gap-y-0.5 text-sm')}
      style={screen ? scaled(2, '1rem') : undefined}>
      <span className="sr-only">Complex, in order: {parts.join(', then ')}</span>
      {parts.map((part, index) => (
        <span key={`${part}-${index}`} aria-hidden className="inline-flex items-center gap-[inherit]">
          {index > 0 && <span className="text-drake-gold">→</span>}{part}
        </span>
      ))}
    </p>
  );
}

interface RoundRailProps {
  rail: Rail;
  /** The rung or interval the room is on (1-based); null when athletes work through it at their own pace. */
  current: number | null;
  variant: Variant;
}

/** Every rung or interval at once, so nobody has to work out the progression on the floor. */
export function RoundRail({ rail, current, variant }: RoundRailProps) {
  const screen = variant === 'screen';
  const count = rail.items.length;
  const valueUnits = count <= 6 ? 3.4 : count <= 9 ? 2.8 : 2.2;
  return (
    <ol aria-label={`All ${count} ${rail.name.toLowerCase()}s`}
      className={screen ? 'flex w-full justify-center gap-[calc(var(--u)*0.7)]' : 'grid gap-1.5'}
      style={screen ? undefined : { gridTemplateColumns: `repeat(${Math.min(count, 5)}, minmax(0, 1fr))` }}>
      {rail.items.map((item, index) => {
        const place = index + 1;
        const state = current == null ? 'open' : place < current ? 'done' : place === current ? 'now' : 'ahead';
        return (
          <li key={place} aria-current={state === 'now' ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-col items-center justify-center text-center leading-none transition-colors duration-300 motion-reduce:transition-none',
              screen
                ? 'max-w-[calc(var(--u)*11)] flex-1 basis-0 gap-[calc(var(--u)*0.4)] rounded-[calc(var(--u)*0.9)] border-[max(2px,calc(var(--u)*0.15))] px-[calc(var(--u)*0.4)] py-[calc(var(--u)*0.8)]'
                : 'gap-1 rounded-xl border px-1 py-2',
              state === 'now' ? 'border-drake-gold bg-drake-gold text-drake-dark'
                : state === 'done' ? 'border-white/10 text-white/50'
                : 'border-white/20 bg-white/[0.07] text-white',
            )}>
            <span className={cn('font-hero uppercase tracking-[0.12em]', state === 'now' ? 'text-drake-dark/80' : state === 'done' ? 'text-white/50' : 'text-white/60', !screen && 'text-[10px]')}
              style={screen ? scaled(0.85, '0.6rem') : undefined}>
              {SHORT_NAME[rail.name]} {place}{state === 'done' && <span className="sr-only"> done</span>}
            </span>
            <span className={cn('font-hero tabular-nums', !screen && 'text-2xl')} style={screen ? scaled(valueUnits, '1.25rem') : undefined}>{item.value}</span>
            <span className={cn('max-w-full truncate font-heading font-semibold', !screen && 'text-[11px]')} style={screen ? scaled(1.05, '0.65rem') : undefined}>
              {item.load ?? (item.value === '1' && rail.unit === 'reps' ? 'rep' : rail.unit)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
