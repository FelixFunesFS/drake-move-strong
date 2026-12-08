import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

/** Zoom links live in a private table: only booked members and staff ever see them. */
export default function JoinLinksCard() {
  const queryClient = useQueryClient();
  const [values, setValues] = useState<Record<string, string>>({});
  const classes = useQuery({
    queryKey: ['online-class-links'],
    queryFn: async () => {
      const [online, links] = await Promise.all([
        supabase.from('classes').select('id,class_types!inner(name)').eq('is_online', true),
        supabase.from('class_join_links').select('class_id,join_url'),
      ]);
      if (online.error) throw online.error;
      if (links.error) throw links.error;
      const saved = new Map((links.data ?? []).map(row => [row.class_id, row.join_url]));
      return (online.data ?? []).map(row => ({ id: row.id, name: (row.class_types as unknown as { name: string }).name, url: saved.get(row.id) ?? '' }));
    },
  });
  useEffect(() => { if (classes.data) setValues(Object.fromEntries(classes.data.map(row => [row.id, row.url]))); }, [classes.data]);
  const save = useMutation({
    mutationFn: async (classId: string) => {
      const url = (values[classId] ?? '').trim();
      if (url && !/^https:\/\/\S+$/.test(url)) throw new Error('Enter the full link, starting with https://');
      const result = url ? await supabase.from('class_join_links').upsert({ class_id: classId, join_url: url }) : await supabase.from('class_join_links').delete().eq('class_id', classId);
      if (result.error) throw result.error;
    },
    onSuccess: () => { toast.success('Zoom link saved. It appears in confirmations and reminders for booked members.'); void queryClient.invalidateQueries({ queryKey: ['online-class-links'] }); },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <Card>
      <CardHeader><CardTitle>Zoom links</CardTitle><CardDescription>One join link per online class. Only members booked into a session get it — in their confirmation, reminders and the member app.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {classes.isError && <p role="alert" className="text-sm text-destructive">{(classes.error as Error).message}</p>}
        {classes.data?.length === 0 && <p className="text-sm text-muted-foreground">No online classes yet.</p>}
        {(classes.data ?? []).map(row => (
          <form key={row.id} className="flex items-end gap-3" onSubmit={event => { event.preventDefault(); save.mutate(row.id); }}>
            <div className="flex-1 space-y-1.5"><Label htmlFor={`link-${row.id}`}>{row.name}</Label><Input id={`link-${row.id}`} type="url" value={values[row.id] ?? ''} onChange={event => setValues(current => ({ ...current, [row.id]: event.target.value }))} placeholder="Paste the meeting link" /></div>
            <Button loading={save.isPending} loadingText="Saving…" type="submit" variant="outline" disabled={save.isPending || (values[row.id] ?? '') === row.url}>Save</Button>
          </form>
        ))}
        {(classes.data ?? []).some(row => !row.url) && <p className="text-sm text-muted-foreground">Online classes without a link send confirmations that only say “Zoom (online)”.</p>}
      </CardContent>
    </Card>
  );
}
