const checkoutConflict = 'A different checkout is already open. Close that checkout first.';
const safeDatabaseMessages = new Set([
  checkoutConflict,
  'Checkout is being prepared. Please try again shortly.',
  'You already have a membership. Manage it through Billing.',
  'Your free intro has already been claimed',
  'The first-cycle offer is for new memberships only',
  'Please review and accept the studio policies before purchasing.',
  'Your membership already includes unlimited classes.',
  'Online purchases are open to pilot members only right now. Please purchase at the studio.',
  'Test mode is only available to studio test accounts.',
  'Choose 1 to 12 weeks and tell us briefly why you need the hold.',
  'A hold needs an active membership.',
  'Your membership payment needs attention before a hold can be requested.',
  'Your membership is already set to end, so a hold is not needed.',
  'Cancel your scheduled plan change before requesting a hold.',
  'You already have a hold request. Cancel it or contact the studio to change it.',
  'This hold was already updated. Refresh and try again.',
  'Staff accounts are removed by the studio owner. Ask them to remove your staff access first.',
  'You already have an open deletion request.',
  'This request was already handled. Refresh and try again.',
  "Remove this person's staff access before deleting their account.",
  'Member not found',
]);

export function billingErrorResponse(error: unknown) {
  const record = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const message = error instanceof Error ? error.message :
    typeof record.message === 'string' && safeDatabaseMessages.has(record.message) ? record.message : 'Request failed';
  if (message === checkoutConflict) return { error: message, code: 'CHECKOUT_ALREADY_OPEN', status: 409 };
  return { error: message, code: 'BILLING_REQUEST_FAILED', status: message === 'Sign in to continue' ? 401 : 400 };
}