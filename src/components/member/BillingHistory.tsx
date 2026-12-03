import { ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBillingData } from '@/hooks/useBillingData';

export function BillingHistory({ userId }: { userId: string }) {
  const { data, error, isLoading } = useBillingData(userId);
  if (isLoading) return <p role="status">Loading billing history…</p>;
  if (error) return <p role="alert" className="text-destructive">{error.message}</p>;
  return <div className="space-y-8">
    <section>
      <h2 className="font-hero text-xl uppercase mb-4">Invoices</h2>
      {!data?.invoices.length && <p className="text-muted-foreground">No invoices yet.</p>}
      <div className="divide-y">
        {data?.invoices.map(invoice => <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div><p className="font-heading font-semibold">{new Intl.NumberFormat('en-US', { style: 'currency', currency: invoice.currency }).format(invoice.amount_due / 100)}</p><p className="text-sm text-muted-foreground">{new Date(invoice.created_at).toLocaleDateString()} · {invoice.status}</p></div>
          {invoice.hosted_invoice_url && <Button asChild variant="outline" size="sm"><a href={invoice.hosted_invoice_url} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Invoice</a></Button>}
        </div>)}
      </div>
    </section>
    <section>
      <h2 className="font-hero text-xl uppercase mb-4">Credit history</h2>
      {!data?.ledger.length && <p className="text-muted-foreground">No credit activity yet.</p>}
      <div className="divide-y">
        {data?.ledger.map(entry => <div key={entry.id} className="flex items-start justify-between gap-4 py-3">
          <div className="min-w-0"><p>{entry.reason || entry.entry_type}</p><p className="text-sm text-muted-foreground">{new Date(entry.created_at).toLocaleDateString()}</p></div>
          <span className="font-hero text-xl shrink-0">{entry.delta > 0 ? '+' : ''}{entry.delta}</span>
        </div>)}
      </div>
    </section>
  </div>;
}