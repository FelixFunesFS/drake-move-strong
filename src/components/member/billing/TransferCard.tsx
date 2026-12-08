import { ArrowRightLeft, CreditCard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { MemberTransfer } from '@/hooks/useMemberTransfer';
import { formatStudio, studioDateKey } from '@/lib/studioTime';
import PurchaseNotice from './PurchaseNotice';

interface Props { transfer: MemberTransfer; planName: string; price: number; blockedReason: string | null; busy: string; onCheckout: (key: string) => void }

/** Shown to a member carried over from PunchPass until their card is on file. The first payment waits for their PunchPass renewal date. */
export default function TransferCard({ transfer, planName, price, blockedReason, busy, onCheckout }: Props) {
  const planKey = transfer.plan_key;
  const renewal = transfer.next_billing_date;
  const upcoming = Boolean(renewal && renewal >= studioDateKey(new Date()));
  const renewalLabel = renewal ? formatStudio(`${renewal}T17:00:00Z`, { weekday: 'long', month: 'long', day: 'numeric' }) : '';
  return (
    <section aria-labelledby="transfer-title" className="rounded-2xl border-2 border-accent bg-card p-5 text-foreground shadow-card">
      <h2 id="transfer-title" className="flex items-center gap-2 font-hero text-xl uppercase"><ArrowRightLeft className="h-5 w-5 text-primary" />Welcome over from PunchPass</h2>
      <p className="mt-3 text-base">
        Your <strong>{planName}</strong> membership continues here at <strong>${price}</strong> every 4 weeks.{' '}
        {upcoming
          ? <>Add your card to keep it going. <strong>Nothing is charged today</strong>: your first payment is not taken before {renewalLabel}, your PunchPass renewal date.</>
          : <>Your PunchPass renewal date has passed, so your first payment is taken when you add your card.</>}
      </p>
      {transfer.credits > 0 && <p className="mt-2 text-sm text-muted-foreground">Your {transfer.credits} remaining class{transfer.credits === 1 ? '' : 'es'} from PunchPass {transfer.credits === 1 ? 'is' : 'are'} already in your account.</p>}
      <div className="mt-4"><PurchaseNotice /></div>
      <Button className="mt-4 w-full sm:w-auto" disabled={Boolean(busy) || Boolean(blockedReason) || !planKey} loading={busy === planKey} loadingText="Preparing…" onClick={() => { if (planKey) onCheckout(planKey); }}>
        <CreditCard className="h-4 w-4" />Add my card
      </Button>
      <p className="mt-3 text-sm text-muted-foreground">{blockedReason ?? 'You can change plans any time after your first payment here.'}</p>
    </section>
  );
}
