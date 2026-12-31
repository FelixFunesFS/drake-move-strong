/** Who hears about what. Technical failures go to the build team only; the owner gets member requests, and only once live. */
export type AlertAudience = 'technical' | 'member_request';

export function alertRecipients(audience: AlertAudience, ops: { alert_email?: string | null; owner_digest_email?: string | null } | null, prelaunch: boolean): string[] {
  const to = audience === 'member_request' && !prelaunch ? [ops?.alert_email, ops?.owner_digest_email] : [ops?.alert_email];
  return [...new Set(to.filter((value): value is string => Boolean(value)))];
}

/** Test-mode payments never email anyone. One for a deleted test account can never be saved, so it is acknowledged to stop the retries. */
export function paymentFailureAction(environment: 'sandbox' | 'live', reason: string): 'alert' | 'retry_quietly' | 'ignore' {
  if (environment === 'live') return 'alert';
  return /violates foreign key constraint "\w*user_id_fkey"/.test(reason) ? 'ignore' : 'retry_quietly';
}
