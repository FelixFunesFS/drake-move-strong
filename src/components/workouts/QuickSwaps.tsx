import { useQuery } from '@tanstack/react-query';
import { ArrowRightLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { doseLabel, LIMITS, type ProgramStep } from '@/lib/workoutProgram';

/** Shared session-only movement alternatives for the phone and coaching shelf. */
export function QuickSwaps({ step, disabled, onSwap }: {
  step: ProgramStep | null; disabled: boolean;
  onSwap: (id: string, name: string, dose: string, cues: string[]) => Promise<boolean>;
}) {
  const exerciseId = step?.exerciseId;
  const library = useQuery({
    queryKey: ['exercise-swaps', exerciseId], enabled: Boolean(exerciseId), staleTime: 300_000,
    queryFn: async () => {
      if (!exerciseId) return null;
      const { data, error } = await supabase.from('exercises').select('regression,progression').eq('id', exerciseId).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const seen = new Set([step?.name.toLowerCase()]);
  const swaps = [
    { kind: 'Easier', name: step?.regression },
    { kind: 'Easier', name: library.data?.regression },
    { kind: 'Harder', name: library.data?.progression },
  ].flatMap(item => {
    const name = item.name?.trim();
    if (!name || seen.has(name.toLowerCase())) return [];
    seen.add(name.toLowerCase());
    return [{ kind: item.kind, name }];
  });
  if (!step || !swaps.length) return null;
  return (
    <div role="group" aria-label="Quick swap" className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-muted-foreground">Quick swap</span>
      {swaps.map(item => <Button key={item.name} type="button" variant="secondary" disabled={disabled}
        onClick={() => void onSwap(step.id, item.name.slice(0, LIMITS.name), doseLabel(step), step.cues)}
        className="h-auto min-h-11 max-w-full whitespace-normal px-3 py-2 text-left text-sm normal-case tracking-normal">
        <ArrowRightLeft className="h-4 w-4 shrink-0" aria-hidden /><span>{item.kind}: {item.name}</span>
      </Button>)}
    </div>
  );
}