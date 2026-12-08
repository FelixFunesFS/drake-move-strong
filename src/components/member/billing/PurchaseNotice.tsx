import { Link } from 'react-router-dom';

/** Visible before checkout, including the recurring-charge authorization and an easy online cancellation route. */
export default function PurchaseNotice() {
  return (
    <aside className="rounded-xl border bg-muted/40 p-4 text-sm leading-relaxed" aria-label="Purchase and cancellation terms">
      <h2 className="font-heading font-semibold">Before you continue</h2>
      <p className="mt-2 text-muted-foreground">By continuing to secure checkout, you authorize Drake Fitness to charge the price shown. For a membership, this includes the disclosed recurring charge every 4 weeks until you cancel. Applicable tax is shown before payment.</p>
      <p className="mt-2 text-muted-foreground">Cancel online any time under <strong>Membership &amp; Billing → Manage payments &amp; cancellation</strong>. Access continues through the paid cycle; no 30-day notice is required. Covered South Carolina contracts also have a third-business-day certified-mail cancellation right and specific death, disability and relocation rights.</p>
      <Link to="/terms#cancellation-rights" className="mt-2 inline-block font-medium text-primary underline underline-offset-4">Read the full cancellation rights and terms</Link>
    </aside>
  );
}
