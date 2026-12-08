import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { usd } from '@/hooks/useMemberBilling';
import { billingRequest } from '@/lib/billingClient';
import { formatStudio } from '@/lib/studioTime';
import type { StripeEnv } from '@/lib/stripe';

interface Preview { kind: 'upgrade' | 'downgrade'; targetName: string; targetPriceCents: number; amountDueCents: number | null; effective: string | null }
interface Props { open: boolean; onOpenChange: (open: boolean) => void; environment: StripeEnv; currentName: string; target: { key: string; name: string; perks: string } }

/** Upgrades start today (prorated charge); downgrades wait for the next renewal so nothing already paid for is lost. */
export default function PlanChangeDialog({ open, onOpenChange, environment, currentName, target }: Props) {
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setPreview(null); setError('');
    billingRequest<Preview>('billing-actions', { action: 'preview_plan_change', environment, target: target.key })
      .then(result => { if (!cancelled) setPreview(result); })
      .catch((cause: Error) => { if (!cancelled) setError(cause.message); });
    return () => { cancelled = true; };
  }, [open, environment, target.key]);

  async function confirm() {
    setSaving(true);
    try {
      const result = await billingRequest<{ changed: 'now' | 'renewal'; effective?: string }>('billing-actions', { action: 'change_plan', environment, target: target.key });
      toast.success(result.changed === 'now' ? `You're on ${target.name}. It can take a few seconds to show here.` : `${target.name} starts ${result.effective ? formatStudio(result.effective, { month: 'long', day: 'numeric' }) : 'at your next renewal'}.`);
      onOpenChange(false);
      await queryClient.invalidateQueries({ queryKey: ['billing'] });
      window.setTimeout(() => void queryClient.invalidateQueries({ queryKey: ['billing'] }), 4000);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The plan could not be changed.'); }
    finally { setSaving(false); }
  }
  const date = preview?.effective ? formatStudio(preview.effective, { weekday: 'long', month: 'long', day: 'numeric' }) : 'your next renewal';
  return (
    <Dialog open={open} onOpenChange={next => { if (!saving) onOpenChange(next); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Switch to {target.name}</DialogTitle><DialogDescription>You are on {currentName} now. {target.perks}</DialogDescription></DialogHeader>
        {error && <p role="alert" className="rounded-lg border border-destructive p-3 text-sm text-destructive">{error}</p>}
        {!preview && !error && <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Working out the details…</div>}
        {preview && (
          <dl className="divide-y rounded-xl border text-sm">
            <div className="flex justify-between gap-4 p-3"><dt className="text-muted-foreground">Starts</dt><dd className="text-right font-medium">{preview.kind === 'upgrade' ? 'Today' : date}</dd></div>
            {preview.kind === 'upgrade' && <div className="flex justify-between gap-4 p-3"><dt className="text-muted-foreground">Charged today</dt><dd className="text-right font-medium">{preview.amountDueCents != null ? `${usd(preview.amountDueCents)} (difference for the rest of this cycle, plus any tax)` : 'The difference for the rest of this cycle'}</dd></div>}
            <div className="flex justify-between gap-4 p-3"><dt className="text-muted-foreground">Then</dt><dd className="text-right font-medium">{usd(preview.targetPriceCents)} every 4 weeks</dd></div>
            {preview.kind === 'downgrade' && <div className="p-3 text-muted-foreground">You keep {currentName} until {date}. You can undo this any time before then.</div>}
          </dl>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Not now</Button>
          <Button loading={saving} loadingText="Changing…" disabled={!preview || saving} onClick={confirm}>{preview?.kind === 'upgrade' ? 'Upgrade and pay now' : 'Schedule change'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
