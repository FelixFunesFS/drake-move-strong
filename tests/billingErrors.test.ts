import { expect, test } from 'bun:test';
import { billingErrorResponse } from '../supabase/functions/_shared/billingErrors';

test('an existing different checkout returns an actionable conflict rather than Request failed', () => {
  expect(billingErrorResponse({ code: 'P0001', message: 'A different checkout is already open. Close that checkout first.' })).toEqual({
    error: 'A different checkout is already open. Close that checkout first.', code: 'CHECKOUT_ALREADY_OPEN', status: 409,
  });
});
test('expected database checkout restrictions retain their safe message', () => {
  expect(billingErrorResponse({ message: 'Your free intro has already been claimed' }).error).toBe('Your free intro has already been claimed');
});
test('unexpected database failures never expose internal SQL details', () => {
  expect(billingErrorResponse({ message: 'relation secret_financial_table does not exist', details: 'private detail' }).error).toBe('Request failed');
});
test('authentication failures keep their unauthorized status', () => {
  expect(billingErrorResponse(new Error('Sign in to continue')).status).toBe(401);
});