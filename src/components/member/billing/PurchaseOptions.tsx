import { CreditCard, Ticket } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usd } from '@/hooks/useMemberBilling';
import { BILLING_OFFERS } from '@/lib/billingRules';
import PurchaseNotice from './PurchaseNotice';

interface Product { product_key: string; name: string; description: string | null; credits: number; price_cents: number; valid_days: number }
interface Props { products: Product[]; showMemberships: boolean; showPacks: boolean; blockedReason: string | null; busy: string; onCheckout: (key: string) => void; /** Carried over from PunchPass: new-member offers do not apply. */ existingMember?: boolean }
const NEW_MEMBER_OFFERS = new Set<string>(['drake_intro_free', 'drake_longevity_first_cycle']);

/** Memberships (when the member has none) and one-time class packs. Buttons stay locked until the policies are accepted. */
export default function PurchaseOptions({ products, showMemberships, showPacks, blockedReason, busy, onCheckout, existingMember = false }: Props) {
  const locked = Boolean(busy) || Boolean(blockedReason);
  return (
    <div className="space-y-8">
      {showMemberships && (
        <section aria-labelledby="choose-membership">
          <h2 id="choose-membership" className="mb-4 font-hero text-xl uppercase">Choose your membership</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {BILLING_OFFERS.filter(offer => !existingMember || !NEW_MEMBER_OFFERS.has(offer.key)).map(offer => (
              <article key={offer.key} className="flex flex-col gap-4 rounded-2xl border bg-card p-5 text-foreground shadow-card">
                <h3 className="font-heading text-lg font-semibold">{offer.name}</h3>
                <p className="font-hero text-4xl">${offer.price}{offer.renewal ? <span className="ml-2 font-sans text-sm text-muted-foreground">{offer.price === offer.renewal ? '/ 4 weeks' : 'first 4 weeks'}</span> : null}</p>
                <p className="flex-1 text-sm text-muted-foreground">{offer.description}</p>
                <p className="text-sm font-medium">{offer.renewal ? `Renews at $${offer.renewal} every 4 weeks until cancelled. Cancel online; access continues through the paid cycle.` : 'One-time offer. No automatic renewal.'}</p>
                <Button disabled={locked} loading={busy === offer.key} loadingText="Preparing…" onClick={() => onCheckout(offer.key)}><CreditCard className="h-4 w-4" />{offer.price === 0 ? 'Claim free intro' : 'Choose membership'}</Button>
              </article>
            ))}
          </div>
        </section>
      )}
      {showPacks && products.length > 0 && (
        <section aria-labelledby="class-packs">
          <h2 id="class-packs" className="mb-1 font-hero text-xl uppercase">{showMemberships ? 'Or pay as you go' : 'Add classes'}</h2>
          <p className="mb-4 text-sm text-muted-foreground">One-time purchases. They never renew and are used after your membership classes.</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {products.map(product => (
              <article key={product.product_key} className="flex flex-col gap-4 rounded-2xl border bg-card p-5 text-foreground shadow-card">
                <h3 className="flex items-center gap-2 font-heading text-lg font-semibold"><Ticket className="h-5 w-5 text-primary" />{product.name}</h3>
                <p className="font-hero text-4xl">{usd(product.price_cents)}{product.credits > 1 && <span className="ml-2 font-sans text-sm text-muted-foreground">{usd(Math.round(product.price_cents / product.credits))} a class</span>}</p>
                <p className="flex-1 text-sm text-muted-foreground">{product.description}</p>
                <Button variant="outline" disabled={locked} loading={busy === product.product_key} loadingText="Preparing…" onClick={() => onCheckout(product.product_key)}><CreditCard className="h-4 w-4" />{`Buy ${product.name.toLowerCase().startsWith('drop') ? 'a drop-in' : 'pack'}`}</Button>
              </article>
            ))}
          </div>
        </section>
      )}
      {(showMemberships || (showPacks && products.length > 0)) && (
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">{blockedReason ?? 'Prices are in US dollars. Applicable tax is shown before payment. One-time packs never renew; memberships renew every 4 weeks until cancelled.'}</p>
          <PurchaseNotice />
        </div>
      )}
    </div>
  );
}
