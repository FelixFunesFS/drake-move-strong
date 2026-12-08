import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { formatStudio } from '@/lib/studioTime';

interface Policy { id: string; version: number; title: string; body: string; published_at: string }

/** Purchases need the current studio policies accepted once; a new version asks again. */
export default function PolicyConsent({ policy, acceptedAt }: { policy: Policy; acceptedAt: string | null }) {
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  async function accept() {
    setSaving(true);
    const { error } = await supabase.rpc('accept_studio_policy', { _policy_id: policy.id });
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Thanks — policies accepted');
    await queryClient.invalidateQueries({ queryKey: ['billing'] });
  }
  const reader = (
    <Dialog>
      <DialogTrigger asChild><Button variant="link" className="h-auto p-0 text-sm">Read the policies</Button></DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
        <DialogHeader><DialogTitle>{policy.title}</DialogTitle><DialogDescription>Version {policy.version} · {formatStudio(policy.published_at, { month: 'long', day: 'numeric', year: 'numeric' })}</DialogDescription></DialogHeader>
        <div className="space-y-4 text-sm leading-relaxed">
          {policy.body.split(/\n{2,}/).map((block, index) => {
            const [first, ...rest] = block.split('\n');
            return rest.length ? <section key={index}><h3 className="font-heading font-semibold">{first}</h3><p className="mt-1 whitespace-pre-line text-muted-foreground">{rest.join('\n')}</p></section> : <p key={index} className="text-muted-foreground">{first}</p>;
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
  if (acceptedAt) return <p className="text-sm text-muted-foreground">You accepted the studio policies (version {policy.version}) on {formatStudio(acceptedAt, { month: 'short', day: 'numeric', year: 'numeric' })}. {reader}</p>;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
      <Checkbox id="accept-policies" className="mt-0.5 h-5 w-5" disabled={saving} onCheckedChange={checked => { if (checked === true) void accept(); }} />
      <div className="text-sm">
        <label htmlFor="accept-policies" className="font-medium">I have read and agree to the Drake Fitness membership and studio policies, including recurring billing and cancellation rights.</label>
        <p className="mt-1 text-muted-foreground">Needed once before your first purchase. {reader}</p>
      </div>
    </div>
  );
}
