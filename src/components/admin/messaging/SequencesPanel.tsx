import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus, Trash2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { supabase } from '@/integrations/supabase/client';
import { MAX_SEQUENCE_EMAILS, describeDelay } from '@/lib/sequenceDraft';
import { AddStepDialog, EnrollMemberDialog, NewSequenceDialog } from './SequenceDialogs';

const STOP_LABEL: Record<string, string> = {
  none: 'Runs to the end',
  has_booking: 'Stops when they book a class',
  booked_again: 'Stops when they book their next class',
  paid_member: 'Stops when they become a paying member',
  payment_resolved: 'Stops when the payment goes through',
  resubscribed: 'Stops when they re-subscribe',
};
const isCustom = (slug: string) => slug.startsWith('custom_');

export default function SequencesPanel() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['message-sequences'] });
  const [creating, setCreating] = useState(false);
  const [enrollInto, setEnrollInto] = useState<string | null>(null);
  const [addTo, setAddTo] = useState<{ id: string; name: string; lastHours: number; count: number } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; name: string; active: number } | null>(null);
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

  const removeStep = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc('admin_remove_sequence_step', { _step_id: id }); if (error) throw error; },
    onSuccess: () => { toast.success('Email removed from the sequence'); void refresh(); void queryClient.invalidateQueries({ queryKey: ['message-templates'] }); },
    onError: (error: Error) => toast.error(error.message),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.rpc('admin_delete_sequence', { _sequence_id: id }); if (error) throw error; },
    onSuccess: () => { toast.success('Sequence deleted'); setDeleting(null); for (const key of ['message-sequences', 'message-templates', 'sequence-enrollments']) void queryClient.invalidateQueries({ queryKey: [key] }); },
    onError: (error: Error) => toast.error(error.message),
  });

  if (sequences.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading sequences" /></div>;
  if (sequences.isError) return <p role="alert" className="text-destructive">{(sequences.error as Error).message}</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">The built-in sequences start on their own. Sequences you create send to members you add by hand.</p>
        <Button onClick={() => setCreating(true)} className="shrink-0"><Plus className="h-4 w-4" />New sequence</Button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
      {(sequences.data ?? []).map(sequence => (
        <Card key={sequence.id} className={sequence.is_active ? undefined : 'opacity-70'}>
          <CardHeader className="flex-row items-start justify-between gap-4 space-y-0">
            <div className="min-w-0">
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
            <Accordion type="single" collapsible><AccordionItem value="steps" className="border-0"><AccordionTrigger className="py-2">{sequence.steps.length} emails · Timing & details</AccordionTrigger><AccordionContent><ol className="divide-y border-y">
              {sequence.steps.map((step, index) => {
                const template = step.message_templates as unknown as { name: string; is_active: boolean } | null;
                return (
                  <li key={step.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{describeDelay(step.delay_hours)}</p>
                      <div className="font-medium">{template?.name ?? step.template_key}{template && !template.is_active && <Badge variant="destructive" className="ml-2">Email off</Badge>}</div>
                    </div>
                    <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                      <Input type="number" min={0} max={4320} defaultValue={step.delay_hours} className="h-9 w-20" aria-label={`Hours after start for ${template?.name ?? step.template_key}`}
                        onBlur={event => { const hours = Number(event.target.value); if (hours !== step.delay_hours) retime.mutate({ id: step.id, hours }); }} />
                      hours in
                    </label>
                    {isCustom(sequence.slug) && sequence.steps.length > 1 && index === sequence.steps.length - 1 && (
                      <Button loading={removeStep.isPending} size="icon" variant="ghost" className="shrink-0 text-destructive" disabled={removeStep.isPending} onClick={() => removeStep.mutate(step.id)} aria-label={`Remove ${template?.name ?? 'the last email'}`}><Trash2 className="h-4 w-4" /></Button>
                    )}
                  </li>
                );
              })}
            </ol></AccordionContent></AccordionItem></Accordion>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setEnrollInto(sequence.id)}><UserPlus className="h-4 w-4" />Add a member</Button>
              {isCustom(sequence.slug) && sequence.steps.length < MAX_SEQUENCE_EMAILS && (
                <Button size="sm" variant="outline" onClick={() => setAddTo({ id: sequence.id, name: sequence.name, count: sequence.steps.length, lastHours: Math.max(0, ...sequence.steps.map(step => step.delay_hours)) })}><Plus className="h-4 w-4" />Add an email</Button>
              )}
              {isCustom(sequence.slug) && (
                <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setDeleting({ id: sequence.id, name: sequence.name, active: sequence.active })}><Trash2 className="h-4 w-4" />Delete</Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
      </div>
      <NewSequenceDialog open={creating} onOpenChange={setCreating} />
      <AddStepDialog sequence={addTo} onClose={() => setAddTo(null)} />
      <EnrollMemberDialog open={Boolean(enrollInto)} onOpenChange={open => { if (!open) setEnrollInto(null); }} presetSequenceId={enrollInto ?? undefined} />
      <Dialog open={Boolean(deleting)} onOpenChange={open => { if (!open) setDeleting(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleting?.name}?</DialogTitle>
            <DialogDescription>
              {deleting?.active ? `${deleting.active} ${deleting.active === 1 ? 'member is' : 'members are'} part-way through and will get no more of its emails. ` : ''}
              The sequence and its emails are removed. Emails already sent stay in Activity. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>Keep it</Button>
            <Button loading={remove.isPending} loadingText="Removing…" variant="destructive" disabled={remove.isPending} onClick={() => deleting && remove.mutate(deleting.id)}>Delete sequence</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
