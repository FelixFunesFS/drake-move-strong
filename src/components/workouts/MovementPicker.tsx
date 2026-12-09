import { useMemo, useState } from 'react';
import { Check, Loader2, Plus, Search, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useMovements } from '@/hooks/useWorkouts';
import { cn } from '@/lib/utils';
import { FAMILY_LABELS, FAMILY_ORDER, LIMITS, type Movement, type MovementFamily } from '@/lib/workoutProgram';

const RECENT_KEY = 'drake-recent-movements';
const readRecent = (): string[] => {
  try { const stored = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]'); return Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : []; }
  catch { return []; }
};
const rememberRecent = (id: string) => {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...readRecent().filter(other => other !== id)].slice(0, 8))); } catch { /* private mode: recents are optional */ }
};

interface MovementPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** A library movement, or null with a typed name for a one-off movement. */
  onPick: (movement: Movement | null, customName?: string) => void;
  title?: string;
  /** Pick several movements, kept across families, then add them together in order. */
  onPickMany?: (movements: Movement[]) => void;
  /** Most movements that still fit where they are going. */
  maxSelect?: number;
}

/** Choose a movement by search, movement family or recent use, or type a one-off. */
export function MovementPicker({ open, onOpenChange, onPick, title = 'Add a movement', onPickMany, maxSelect = 30 }: MovementPickerProps) {
  const [selected, setSelected] = useState<Movement[]>([]);
  const multiple = Boolean(onPickMany);
  const movements = useMovements();
  const [search, setSearch] = useState('');
  const [family, setFamily] = useState<MovementFamily | 'all'>('all');
  const term = search.trim().toLowerCase();

  const { recent, results } = useMemo(() => {
    const all = movements.data ?? [];
    const matches = all.filter(movement =>
      (family === 'all' || movement.family === family)
      && (!term || movement.name.toLowerCase().includes(term) || movement.cues.some(cue => cue.toLowerCase().includes(term))));
    const recentIds = open && !term && family === 'all' ? readRecent() : [];
    return { results: matches, recent: recentIds.map(id => all.find(movement => movement.id === id)).filter((movement): movement is Movement => Boolean(movement)) };
  }, [movements.data, family, term, open]);
  const families = FAMILY_ORDER.filter(key => (movements.data ?? []).some(movement => movement.family === key));

  const close = (next: boolean) => { onOpenChange(next); if (!next) { setSearch(''); setFamily('all'); setSelected([]); } };
  const isSelected = (movement: Movement) => selected.some(item => item.id === movement.id);
  const choose = (movement: Movement) => {
    if (!multiple) { rememberRecent(movement.id); onPick(movement); close(false); return; }
    setSelected(current => current.some(item => item.id === movement.id) ? current.filter(item => item.id !== movement.id)
      : current.length >= maxSelect ? current : [...current, movement]);
  };
  const addSelected = () => { selected.forEach(movement => rememberRecent(movement.id)); onPickMany?.(selected); close(false); };
  const custom = search.trim().slice(0, LIMITS.name);

  const row = (movement: Movement) => {
    const on = multiple && isSelected(movement);
    return (
    <li key={movement.id}>
      <button type="button" onClick={() => choose(movement)} aria-pressed={multiple ? on : undefined}
        disabled={multiple && !on && selected.length >= maxSelect}
        className={cn('flex min-h-14 w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50', on && 'bg-tide/15 hover:bg-tide/20')}>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{movement.name}</span>
            {movement.is_unilateral && <Badge variant="outline" className="text-[11px]">One side at a time</Badge>}
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {FAMILY_LABELS[movement.family]}{movement.cues[0] ? ` · “${movement.cues[0]}”` : ''}
          </span>
          {movement.contraindications && <span className="mt-0.5 block text-xs text-muted-foreground">Note: {movement.contraindications}</span>}
        </span>
        {multiple ? (
          <span aria-hidden className={cn('mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border')}>
            {on && <span className="text-[11px] font-semibold tabular-nums">{selected.findIndex(item => item.id === movement.id) + 1}</span>}
          </span>
        ) : <Plus className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
      </button>
    </li>
    );
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="flex max-h-[88dvh] max-w-xl flex-col gap-0 p-0 text-foreground">
        <DialogHeader className="space-y-3 border-b p-5 pb-4">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">Search the movement library, filter by family, or type a one-off movement.</DialogDescription>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input autoFocus value={search} onChange={event => setSearch(event.target.value)} placeholder="Search movements or cues" aria-label="Search movements" className="h-11 pl-9" maxLength={LIMITS.name} />
          </div>
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Movement family">
            {(['all', ...families] as const).map(key => (
              <button key={key} type="button" aria-pressed={family === key} onClick={() => setFamily(key)}
                className={cn('min-h-9 shrink-0 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  family === key ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:bg-muted')}>
                {key === 'all' ? 'All' : FAMILY_LABELS[key]}
              </button>
            ))}
          </div>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {movements.isLoading && <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" aria-label="Loading movements" /></div>}
          {movements.isError && <p role="alert" className="p-4 text-sm text-destructive">The movement library could not be loaded. Check your connection and try again.</p>}
          {recent.length > 0 && (
            <>
              <p className="px-3 pb-1 pt-2 font-hero text-xs uppercase tracking-[0.14em] text-muted-foreground">Recently used</p>
              <ul>{recent.map(row)}</ul>
              <p className="px-3 pb-1 pt-4 font-hero text-xs uppercase tracking-[0.14em] text-muted-foreground">All movements</p>
            </>
          )}
          <ul>{results.map(row)}</ul>
          {movements.data && results.length === 0 && (
            <p className="p-4 text-sm text-muted-foreground">No movement in the library matches{term ? ` “${search.trim()}”` : ' this family'}. {term ? 'You can still use it as a one-off below.' : ''}</p>
          )}
        </div>

        <div className="space-y-2 border-t p-3">
          {multiple && selected.length > 0 && <>
            <ul className="flex max-h-20 flex-wrap gap-1.5 overflow-y-auto" aria-label="Selected movements">
              {selected.map((movement, index) => (
                <li key={movement.id} className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pl-2.5 pr-0.5 text-sm">
                  <span className="tabular-nums text-muted-foreground">{index + 1}.</span>{movement.name}
                  <button type="button" onClick={() => choose(movement)} aria-label={`Unselect ${movement.name}`}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><X className="h-3.5 w-3.5" /></button>
                </li>
              ))}
            </ul>
            <Button type="button" className="h-11 w-full" onClick={addSelected}>
              <Check className="mr-2 h-4 w-4" />Add {selected.length} movement{selected.length === 1 ? '' : 's'}
            </Button>
          </>}
          {multiple && selected.length === 0 && <p className="px-1 text-xs text-muted-foreground">Tap movements to select them, in the order you want them. {maxSelect < 30 ? `Room for ${maxSelect} more.` : ''}</p>}
          <Button type="button" variant="outline" className="h-11 w-full justify-start" disabled={!custom} onClick={() => { onPick(null, custom); close(false); }}>
            <Plus className="mr-2 h-4 w-4 shrink-0" />
            <span className="truncate">{custom ? `Use “${custom}” as a one-off movement` : 'Type a name above to add a one-off movement'}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
