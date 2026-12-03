import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { supabase } from '@/integrations/supabase/client';

const STOP_LABEL: Record<string, string> = {
  none: 'Runs to the end',
  has_booking: 'Stops when they book a class',
  booked_again: 'Stops when they book their next class',
  paid_member: 'Stops when they become a paying member',
  payment_resolved: 'Stops when the payment goes through',
  resubscribed: 'Stops when they re-subscribe',
};
const timing = (hours: number) => hours === 0 ? 'Right away' : hours < 24 ? `After ${hours} h` : `Day ${Math.round(hours / 24)}`;

export default function SequencesPanel() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['message-sequences'] });
  const sequences = useQuery({
    queryKey: ['message-sequences'],
    queryFn: async () => {
      const [list, steps, enrollments] = await Promise.all([
        supabase.from('message_sequences').select('id,slug,name,description,trigger_label,stop_condition,is_active').order('name'),
        supabase.from('sequence_steps').select('id,sequence_id,step_order,delay_hours,template_key,message_templates(name,is_active)').order('step_order'),
        supabase.from('sequence_enrollments').select('sequence_id').eq('status', 'active'),
      ]);
      for (const result of [list, steps, enrollments]) if (result.error) throw result.error;
      return (list.data ?? []).map(sequence => ({
        ...sequence,
        steps: (steps.data ?? []).filter(step => step.sequence_id === sequence.id),
        active: (enrollments.data ?? []).filter(row => row.sequence_id === sequence.id).length,
      }));
    },
  });
  const toggle = useMutation({
    mutationFn: async ({ id, on }: { id: string; on: boolean }) => { const { error } = await supabase.from('message_sequences').update({ is_active: on }).eq('id', id); if (error) throw error; return on; },
    onSuccess: on => { toast.success(on ? 'Sequence turned on' : 'Sequence paused. Enrolled members stay where they are until it is turned back on.'); void refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });
  const retime = useMutation({
    mutationFn: async ({ id, hours }: { id: string; hours: number }) => {
      if (!Number.isInteger(hours) || hours < 0 || hours > 4320) throw new Error('Enter a delay between 0 and 4,320 hours (180 days).');
      const { error } = await supabase.from('sequence_steps').update({ delay_hours: hours }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Timing saved for future sends'); void refresh(); },
    onError: (error: Error) => toast.error(error.message),
  });

  if (sequences.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading sequences" /></div>;
  if (sequences.isError) return <p role="alert" className="text-destructive">{(sequences.error as Error).message}</p>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {(sequences.data ?? []).map(sequence => (
        <Card key={sequence.id} className={sequence.is_active ? undefined : 'opacity-70'}>
          <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle className="text-lg">{sequence.name}</CardTitle>
              <CardDescription className="mt-1">{sequence.description}</CardDescription>
            </div>
            <Switch checked={sequence.is_active} disabled={toggle.isPending} onCheckedChange={on => toggle.mutate({ id: sequence.id, on })} aria-label={`${sequence.name} on or off`} />
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">Starts: {sequence.trigger_label ?? 'Manual'}</Badge>
              <Badge variant="outline">{STOP_LABEL[sequence.stop_condition] ?? sequence.stop_condition}</Badge>
              <Badge variant={sequence.active ? 'default' : 'secondary'}>{sequence.active} enrolled now</Badge>
            </div>
            <ol className="divide-y rounded-lg border">
              {sequence.steps.map(step => {
                const template = step.message_templates as unknown as { name: string; is_active: boolean } | null;
                return (
                  <li key={step.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{timing(step.delay_hours)}</p>
                      <div className="font-medium">{template?.name ?? step.template_key}{template && !template.is_active && <Badge variant="destructive" className="ml-2">Email off</Badge>}</div>
                    </div>
                    <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                      <Input type="number" min={0} max={4320} defaultValue={step.delay_hours} className="h-9 w-20" aria-label={`Hours after start for ${template?.name ?? step.template_key}`}
                        onBlur={event => { const hours = Number(event.target.value); if (hours !== step.delay_hours) retime.mutate({ id: step.id, hours }); }} />
                      hours in
                    </label>
                  </li>
                );
              })}
            </ol>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
