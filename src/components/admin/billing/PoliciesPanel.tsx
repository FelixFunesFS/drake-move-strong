import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import { formatStudio } from '@/lib/studioTime';

/** Members accept the latest version before buying. Publishing a new version asks everyone to accept again at their next purchase. */
export default function PoliciesPanel() {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [confirming, setConfirming] = useState(false);
  const policies = useQuery({
    queryKey: ['studio-policies'],
    queryFn: async () => {
      const { data, error } = await supabase.from('studio_policies').select('id,version,title,body,published_at').order('version', { ascending: false }).limit(10);
      if (error) throw error;
      const current = data?.[0] ?? null;
      const accepted = current ? await supabase.from('policy_acceptances').select('user_id', { count: 'exact', head: true }).eq('policy_id', current.id) : { count: 0, error: null };
      if (accepted.error) throw accepted.error;
      return { versions: data ?? [], current, accepted: accepted.count ?? 0 };
    },
  });
  useEffect(() => { if (policies.data?.current) { setTitle(policies.data.current.title); setBody(policies.data.current.body); } }, [policies.data?.current]);
  const publish = useMutation({
    mutationFn: async () => { const { data, error } = await supabase.rpc('publish_studio_policy', { _title: title.trim(), _body: body.trim() }); if (error) throw error; return data; },
    onSuccess: version => { toast.success(`Version ${version} published`); setConfirming(false); void queryClient.invalidateQueries({ queryKey: ['studio-policies'] }); },
    onError: (error: Error) => { toast.error(error.message); setConfirming(false); },
  });

  if (policies.isLoading) return <div className="flex justify-center py-12"><Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Loading policies" /></div>;
  if (policies.isError || !policies.data) return <p role="alert" className="text-destructive">{(policies.error as Error)?.message}</p>;
  const { current, accepted, versions } = policies.data;
  const changed = current ? title.trim() !== current.title || body.trim() !== current.body : true;
  const valid = title.trim().length >= 3 && body.trim().length >= 50;

  return (
    <div className="max-w-3xl space-y-6">
      {current && <p className="rounded-xl bg-muted p-4 text-sm">Members currently accept <strong>version {current.version}</strong>, published {formatStudio(current.published_at, { month: 'long', day: 'numeric', year: 'numeric' })}. <strong>{accepted}</strong> member{accepted === 1 ? ' has' : 's have'} accepted it.</p>}
      <div className="space-y-1.5"><Label htmlFor="policy-title">Title</Label><Input id="policy-title" value={title} maxLength={120} onChange={event => setTitle(event.target.value)} /></div>
      <div className="space-y-1.5">
        <Label htmlFor="policy-body">Policy text</Label>
        <Textarea id="policy-body" value={body} rows={22} maxLength={20000} onChange={event => setBody(event.target.value)} className="font-mono text-sm" />
        <p className="text-sm text-muted-foreground">Leave a blank line between sections. The first line of each section is shown as its heading.</p>
      </div>
      <Button disabled={!changed || !valid || publish.isPending} onClick={() => setConfirming(true)}>Publish as version {(current?.version ?? 0) + 1}</Button>
      {versions.length > 1 && <p className="text-sm text-muted-foreground">Earlier versions: {versions.slice(1).map(item => `v${item.version} (${formatStudio(item.published_at, { month: 'short', day: 'numeric', year: 'numeric' })})`).join(', ')}. They stay on file with each member's acceptance.</p>}
      <ConfirmDialog open={confirming} onOpenChange={setConfirming} title="Publish new policies?" description="Every member will be asked to accept this version before their next purchase. Earlier acceptances stay on record." confirmLabel="Publish" busy={publish.isPending} onConfirm={() => publish.mutate()} />
    </div>
  );
}
