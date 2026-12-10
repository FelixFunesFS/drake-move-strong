export interface ClientSnapshot {
  email: string | null;
  full_name: string;
  phone: string | null;
  classes: number;
  last_attended: string | null;
}
export interface ClientTransfer {
  email: string;
  first_name: string | null;
  last_name: string | null;
  plan_key: string | null;
  credits: number;
  source_pass: string | null;
  next_billing_date: string | null;
  credits_expire_on: string | null;
  status: string;
}
/** Viewing source clients never activates an account, grants credits or sends messages. */
export function currentClientDirectory(snapshots: ClientSnapshot[], transfers: ClientTransfer[]) {
  const byEmail = new Map(transfers.map(row => [row.email.trim().toLowerCase(), row]));
  const rows = snapshots.map(row => ({ ...row, transfer: byEmail.get(row.email?.trim().toLowerCase() ?? '') ?? null }));
  const present = new Set(snapshots.map(row => row.email?.trim().toLowerCase()));
  for (const transfer of transfers) {
    if (present.has(transfer.email.trim().toLowerCase())) continue;
    rows.push({ email: transfer.email, full_name: `${transfer.first_name ?? ''} ${transfer.last_name ?? ''}`.trim(), phone: null, classes: 0, last_attended: null, transfer });
  }
  return rows.sort((a, b) => a.full_name.localeCompare(b.full_name));
}