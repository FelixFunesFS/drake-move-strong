const checkoutConflict = 'A different checkout is already open. Close that checkout first.';
const safeDatabaseMessages = new Set([
  checkoutConflict,
  'Checkout is being prepared. Please try again shortly.',
  'You already have a membership. Manage it through Billing.',
  'Your free intro has already been claimed',
  'The first-cycle offer is for new memberships only',
]);

export function billingErrorResponse(error: unknown) {
  const record = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  const message = error instanceof Error ? error.message :
    typeof record.message === 'string' && safeDatabaseMessages.has(record.message) ? record.message : 'Request failed';
  if (message === checkoutConflict) return { error: message, code: 'CHECKOUT_ALREADY_OPEN', status: 409 };
  return { error: message, code: 'BILLING_REQUEST_FAILED', status: message === 'Sign in to continue' ? 401 : 400 };
}