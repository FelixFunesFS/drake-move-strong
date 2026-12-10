/** Current published terms; public pages and the assistant use these same policy statements. */
export const STUDIO_POLICY = {
  classCancellation: 'Cancel before the scheduled class start and your class credit is returned automatically. The app does not currently impose a late-cancellation or no-show penalty.',
  membershipRenewal: 'Memberships renew every 4 weeks with no long-term commitment. You can cancel online anytime under Membership & Billing; access continues through the paid cycle.',
} as const;

export function policyAnswer(question: string): string | undefined {
  if (/cancel.*(booking|class)|reschedule.*booking/i.test(question)) return STUDIO_POLICY.classCancellation;
  if (/contract|commitment/i.test(question)) return STUDIO_POLICY.membershipRenewal;
  return undefined;
}