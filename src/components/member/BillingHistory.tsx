import type { ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBillingData } from '@/hooks/useBillingData';
import type { Tables } from '@/integrations/supabase/types';
import { formatStudio } from '@/lib/studioTime';

const money = (cents: number, currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100);
const day = (value: string) => formatStudio(value, { month: 'short', day: 'numeric', year: 'numeric' });
const STATUS: Record<string, string> = { paid: 'Paid', open: 'Due', draft: 'Preparing', void: 'Cancelled', uncollectible: 'Unpaid' };

/** Invoices and the credit ledger. `invoiceAction` lets the admin view add its own controls per invoice. */
export function BillingHistory({ userId, invoiceAction }: { userId: string; invoiceAction?: (invoice: Tables<'invoices'>) => ReactNode }) {
  const { data, error, isLoading } = useBillingData(userId);
  if (isLoading) return <p role="status">Loading billing history…</p>;
  if (error) return <p role="alert" className="text-destructive">{error.message}</p>;
  // Zero-dollar records (a hold or a free intro) are not payments and would only confuse.
  const invoices = (data?.invoices ?? []).filter(invoice => invoice.amount_due > 0 || invoice.amount_paid > 0);
  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-4 font-hero text-xl uppercase">Payments & receipts</h2>
        {!invoices.length && <p className="text-muted-foreground">No payments yet.</p>}
        <div className="divide-y rounded-xl border bg-card px-4 text-foreground empty:hidden sm:px-5">
          {invoices.map(invoice => (
            <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div className="min-w-0">
                <p className="font-heading font-semibold">{money(invoice.status === 'paid' ? invoice.amount_paid : invoice.amount_due, invoice.currency)}{invoice.description ? <span className="ml-2 font-sans text-sm font-normal text-muted-foreground">{invoice.description}</span> : null}</p>
                <p className="text-sm text-muted-foreground">{day(invoice.paid_at ?? invoice.created_at)} · {STATUS[invoice.status] ?? invoice.status}{invoice.refunded_amount > 0 ? ` · ${money(invoice.refunded_amount, invoice.currency)} refunded` : ''}</p>
              </div>
              <div className="flex items-center gap-2">
                {invoiceAction?.(invoice)}
                {invoice.hosted_invoice_url && <Button asChild variant="outline" size="sm"><a href={invoice.hosted_invoice_url} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-4 w-4" />{invoice.status === 'open' ? 'Pay' : 'Receipt'}</a></Button>}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="mb-4 font-hero text-xl uppercase">Class credit history</h2>
        {!data?.ledger.length && <p className="text-muted-foreground">No credit activity yet.</p>}
        <div className="divide-y rounded-xl border bg-card px-4 text-foreground empty:hidden sm:px-5">
          {data?.ledger.map(entry => (
            <div key={entry.id} className="flex items-start justify-between gap-4 py-3">
              <div className="min-w-0"><p>{entry.reason || entry.entry_type}</p><p className="text-sm text-muted-foreground">{day(entry.created_at)}</p></div>
              <span className="shrink-0 font-hero text-xl">{entry.delta > 0 ? '+' : ''}{entry.delta}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
