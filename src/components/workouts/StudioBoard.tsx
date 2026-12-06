/** Shared pieces of the Studio Display and its phone remote: complex order and full progression boards. */
import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import type { Rail, RailItem } from '@/lib/workoutTimeline';

type Variant = 'screen' | 'phone';
type RoundState = 'open' | 'done' | 'now' | 'ahead';

/** Type on the studio TV scales with its 16:9 frame (`--u`, set by the display); the phone remote uses fixed sizes. */
const scaled = (units: number, floor: string): CSSProperties => ({ fontSize: `max(${floor}, calc(var(--u) * ${units}))` });
const SHORT_NAME: Record<Rail['name'], string> = { Rung: 'Rung', Round: 'Round', Minute: 'Min', Interval: 'No.' };
const roundState = (place: number, current: number | null): RoundState =>
  current == null ? 'open' : place < current ? 'done' : place === current ? 'now' : 'ahead';

/** A complex: its movements in the order they are done, back to back. */
export function ComplexFlow({ parts, variant }: { parts: string[]; variant: Variant }) {
  if (parts.length === 0) return null;
  const screen = variant === 'screen';
  return (
    <p className={cn('flex max-w-full flex-wrap items-center justify-center font-heading font-semibold text-foreground', screen ? 'gap-x-[calc(var(--u)*0.9)] gap-y-1' : 'gap-x-2 gap-y-0.5 text-sm')}
      style={screen ? scaled(2, '1rem') : undefined}>
      <span className="sr-only">Complex, in order: {parts.join(', then ')}</span>
      {parts.map((part, index) => (
        <span key={`${part}-${index}`} aria-hidden className="inline-flex items-center gap-[inherit]">
          {index > 0 && <span className="text-focal-strong">→</span>}{part}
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

const stateClass = (state: RoundState) => cn(
  state === 'now' && 'bg-accent text-accent-foreground',
  state === 'done' && 'bg-surface-1 text-muted-foreground',
  (state === 'open' || state === 'ahead') && 'bg-surface-1 text-foreground',
);

/** One fitted table: movements are read once on the left, and every round target stays inside the available width. */
function MatrixTable({ items, current, variant, offset = 0 }: { items: RailItem[]; current: number | null; variant: Variant; offset?: number }) {
  const screen = variant === 'screen';
  const rows = items[0]?.lines ?? [];
  const dense = rows.length >= 5;
  const hasLoads = items.some(item => item.load);
  const firstWidth = screen
    ? items.length <= 3 ? '28%' : items.length <= 5 ? '26%' : '24%'
    : items.length <= 3 ? '36%' : '32%';
  const valueUnits = items.length <= 4 ? (dense ? 2 : 2.65) : items.length <= 6 ? 2.05 : 1.7;

  return (
    <div className={cn('mx-auto w-full min-w-0 overflow-hidden border border-border/70 bg-surface-1', screen ? 'max-w-5xl rounded-[calc(var(--u)*0.7)]' : 'max-w-full rounded-lg')}>
      <table className="w-full table-fixed border-collapse" aria-label={`Rounds ${offset + 1} to ${offset + items.length}, with every movement and rep target`}>
        <colgroup>
          <col style={{ width: firstWidth }} />
          {items.map((item, index) => <col key={offset + index} />)}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" className={cn('border-b border-border/70 text-left font-hero uppercase tracking-[0.12em] text-muted-foreground', screen ? 'px-[calc(var(--u)*0.75)] py-[calc(var(--u)*0.45)]' : 'px-2 py-2 text-[9px]')}
              style={screen ? scaled(0.85, '0.65rem') : undefined}>Movement</th>
            {items.map((item, index) => {
              const place = offset + index + 1;
              const state = roundState(place, current);
              return (
                <th key={place} scope="col" aria-current={state === 'now' ? 'step' : undefined}
                  className={cn('border-b border-l border-border/70 px-1 text-center font-hero uppercase tracking-[0.08em]', stateClass(state), screen ? 'py-[calc(var(--u)*0.45)]' : 'py-2 text-[10px]')}
                  style={screen ? scaled(0.9, '0.65rem') : undefined}>
                  {screen ? `Round ${place}` : `R${place}`}
                  {state === 'done' && <span className="sr-only"> completed</span>}
                  {state === 'now' && <span className="sr-only"> current</span>}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={`${row.name}-${rowIndex}`} className={rowIndex % 2 === 0 ? 'bg-surface-1' : 'bg-surface-2'}>
              <th scope="row" className={cn('border-b border-border/50 text-left align-middle font-heading font-semibold leading-tight text-foreground [overflow-wrap:anywhere]', screen ? 'px-[calc(var(--u)*0.75)] py-[calc(var(--u)*0.35)]' : 'px-2 py-2.5 text-xs sm:text-sm')}
                style={screen ? scaled(dense ? 1.05 : 1.25, '0.7rem') : undefined}>{row.name}</th>
              {items.map((item, index) => {
                const place = offset + index + 1;
                const state = roundState(place, current);
                return (
                  <td key={place} className={cn('border-b border-l border-border/50 text-center align-middle font-hero tabular-nums leading-none', state === 'now' ? 'bg-accent text-accent-foreground' : state === 'done' ? 'text-muted-foreground' : 'text-foreground', screen ? 'px-[calc(var(--u)*0.2)] py-[calc(var(--u)*0.35)]' : 'px-0.5 py-2.5', !screen && (items.length > 4 ? 'text-base' : 'text-2xl'))}
                    style={screen ? scaled(valueUnits, '1rem') : undefined}>
                    {item.lines?.[rowIndex]?.reps || '—'}
                  </td>
                );
              })}
            </tr>
          ))}
          {hasLoads && (
            <tr>
              <th scope="row" className={cn('text-left font-heading font-semibold text-muted-foreground', screen ? 'px-[calc(var(--u)*0.75)] py-[calc(var(--u)*0.4)]' : 'px-2 py-2 text-[10px]')}
                style={screen ? scaled(0.9, '0.65rem') : undefined}>Load</th>
              {items.map((item, index) => {
                const place = offset + index + 1;
                const state = roundState(place, current);
                return (
                  <td key={place} className={cn('border-l border-border/50 text-center align-middle font-heading font-semibold leading-tight [overflow-wrap:anywhere]', stateClass(state), screen ? 'px-[calc(var(--u)*0.25)] py-[calc(var(--u)*0.4)]' : 'px-0.5 py-2 text-[9px]')}
                    style={screen ? scaled(0.85, '0.6rem') : undefined}>{item.load ?? '—'}</td>
                );
              })}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function MatrixBoard({ rail, current, variant }: RoundRailProps) {
  // Ten narrow columns are clear on a TV but not on a phone. Split only the phone board into complete, fitted tables.
  if (variant === 'screen') return <MatrixTable items={rail.items} current={current} variant={variant} />;
  const chunks: RailItem[][] = [];
  for (let index = 0; index < rail.items.length; index += 5) chunks.push(rail.items.slice(index, index + 5));
  return (
    <div className="w-full min-w-0 space-y-3">
      {chunks.map((items, index) => <MatrixTable key={index * 5} items={items} current={current} variant="phone" offset={index * 5} />)}
    </div>
  );
}

/** Every rung, round or interval at once, so nobody has to work out the progression on the floor. */
export function RoundRail({ rail, current, variant }: RoundRailProps) {
  const screen = variant === 'screen';
  const count = rail.items.length;
  if (rail.items.some(item => item.lines && item.lines.length > 0)) return <MatrixBoard rail={rail} current={current} variant={variant} />;

  const valueUnits = count <= 4 ? 3.4 : count <= 6 ? 3 : count <= 9 ? 2.35 : 1.85;
  const gridStyle: CSSProperties = screen
    ? { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, gap: `calc(var(--u) * ${count > 8 ? 0.35 : 0.6})` }
    : { gridTemplateColumns: `repeat(${Math.min(count, 5)}, minmax(0, 1fr))` };

  return (
    <ol aria-label={`All ${count} ${rail.name.toLowerCase()}s`} className={cn('grid w-full min-w-0', !screen && 'gap-1.5')} style={gridStyle}>
      {rail.items.map((item, index) => {
        const place = index + 1;
        const state = roundState(place, current);
        return (
          <li key={place} aria-current={state === 'now' ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-col items-center justify-center text-center leading-none transition-colors duration-300 motion-reduce:transition-none',
              screen
                ? 'gap-[calc(var(--u)*0.35)] rounded-[calc(var(--u)*0.7)] border-[max(1px,calc(var(--u)*0.1))] px-[calc(var(--u)*0.2)] py-[calc(var(--u)*0.65)]'
                : 'gap-1 rounded-xl border px-1 py-2',
              state === 'now' ? 'border-accent bg-accent text-accent-foreground'
                : state === 'done' ? 'border-border/50 bg-surface-1 text-muted-foreground'
                : 'border-border/70 bg-surface-1 text-foreground',
            )}>
            <span className={cn('max-w-full font-hero uppercase tracking-[0.1em]', state === 'now' ? 'text-accent-foreground/80' : state === 'done' ? 'text-muted-foreground' : 'text-muted-foreground', !screen && 'text-[10px]')}
              style={screen ? scaled(count > 8 ? 0.7 : 0.85, '0.6rem') : undefined}>
              {SHORT_NAME[rail.name]} {place}{state === 'done' && <span className="sr-only"> done</span>}
            </span>
            <span className={cn('font-hero tabular-nums', !screen && 'text-2xl')} style={screen ? scaled(valueUnits, '1.1rem') : undefined}>{item.value}</span>
            <span className={cn('line-clamp-2 max-w-full break-words font-heading font-semibold leading-tight [overflow-wrap:anywhere]', !screen && 'text-[11px]')} style={screen ? scaled(0.95, '0.6rem') : undefined}>
              {item.load ?? (item.value === '1' && rail.unit === 'reps' ? 'rep' : rail.unit)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
