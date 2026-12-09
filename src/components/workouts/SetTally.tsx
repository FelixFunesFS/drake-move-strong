import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Minus, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';
import type { ProgramStep } from '@/lib/workoutProgram';
import type { Segment } from '@/lib/workoutTimeline';

export interface LoggedSet { stepId: string; name: string; reps: string; load: string; at: string }

const firstNumber = (text: string | null | undefined) => Number(/\d+/.exec(text ?? '')?.[0] ?? 0);

/** 1-on-1 set log: tap reps and load per set. Coach-private, stored with the session's class note, never on the studio screen. */
export function SetTally({ sessionId, step, segment, ended }: { sessionId: string; step: ProgramStep | null; segment: Segment | null; ended: boolean }) {
  const queryClient = useQueryClient();
  const key = ['display-sets', sessionId];
  const [open, setOpen] = useState(false);
  const [reps, setReps] = useState(0);
  const [load, setLoad] = useState('');
  const sets = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from('display_session_logs').select('set_log').eq('session_id', sessionId).maybeSingle();
      if (error) throw error;
      const entries = data?.set_log;
      if (!Array.isArray(entries)) return [];
      return entries.flatMap((entry): LoggedSet[] => {
        if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [];
        const { stepId, name, reps, load, at } = entry;
        if (typeof stepId !== 'string' || typeof name !== 'string' || typeof reps !== 'string' || typeof load !== 'string' || typeof at !== 'string') return [];
        return [{ stepId, name, reps, load, at }];
      });
    },
  });
  const save = useMutation({
    mutationFn: async (entries: LoggedSet[]) => {
      const { error } = await supabase.rpc('save_display_set_log' as never, { _session_id: sessionId, _entries: entries } as never);
      if (error) throw error;
      return entries;
    },
    onSuccess: entries => queryClient.setQueryData(key, entries),
    onError: (error: Error) => toast.error(`Not saved: ${error.message}`),
  });

  // Start each movement from its planned target.
  useEffect(() => { setReps(firstNumber(segment?.dose)); setLoad(segment?.load ?? step?.load ?? ''); }, [segment?.stepId, segment?.dose]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = sets.data ?? [];
  if (ended && list.length === 0) return null;
  const add = () => step && save.mutate([...list, { stepId: step.id, name: step.name.slice(0, 80), reps: reps ? String(reps) : '', load: load.trim().slice(0, 24), at: new Date().toISOString() }]);
  const remove = (index: number) => save.mutate(list.filter((_, i) => i !== index));
  const forStep = step ? list.filter(item => item.stepId === step.id).length : 0;

  return (
    <section aria-label="Set log" className="min-w-0 rounded-lg bg-surface-1 p-4">
      <Button variant="ghost" type="button" aria-expanded={open || ended} onClick={() => setOpen(value => !value)} disabled={ended}
        className="flex h-auto min-h-11 w-full items-center justify-between gap-3 whitespace-normal text-left normal-case tracking-normal">
        <span>
          <span className="block font-semibold">{ended ? 'Sets logged' : 'Track sets'}</span>
          <span className="block text-xs text-muted-foreground">{list.length ? `${list.length} logged${forStep && !ended ? ` · ${forStep} for this movement` : ''}` : 'For 1-on-1s: reps and load per set'}</span>
        </span>
        {!ended && <ChevronDown className={cn('h-5 w-5 shrink-0 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden />}
      </Button>
      {(open || ended) && (
        <div className="mt-3 space-y-3">
          {!ended && step && (
            <div className="space-y-2">
              <p className="truncate text-sm font-medium">{step.name}</p>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                <div className="flex items-center gap-1 rounded-xl bg-surface-2 p-1.5" role="group" aria-label="Reps">
                  <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" disabled={reps <= 0} onClick={() => setReps(value => Math.max(0, value - 1))} aria-label="One rep fewer"><Minus aria-hidden /></Button>
                  <p className="min-w-0 flex-1 text-center leading-tight"><span className="block text-xs text-muted-foreground">Reps</span><span className="font-semibold tabular-nums">{reps || '–'}</span></p>
                  <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" disabled={reps >= 999} onClick={() => setReps(value => value + 1)} aria-label="One rep more"><Plus aria-hidden /></Button>
                </div>
                <Input aria-label="Load, for example 16 kg" placeholder="Load" value={load} maxLength={24} onChange={event => setLoad(event.target.value)} className="h-[3.75rem] rounded-xl text-center" />
              </div>
              <Button type="button" className="h-12 w-full" loading={save.isPending} loadingText="Saving…" onClick={add}>Log set {forStep + 1}</Button>
            </div>
          )}
          {list.length > 0 && (
            <ol className="divide-y divide-border rounded-xl bg-surface-2">
              {list.map((item, index) => ({ item, index })).reverse().map(({ item, index }) => (
                <li key={`${item.at}-${index}`} className="flex min-w-0 items-center gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{[item.reps && `${item.reps} reps`, item.load].filter(Boolean).join(' · ') || 'Done'}</span>
                  <Button type="button" variant="ghost" size="icon" className="h-10 w-10 shrink-0" disabled={save.isPending} onClick={() => remove(index)} aria-label={`Remove ${item.name} set`}><X className="h-4 w-4" aria-hidden /></Button>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
