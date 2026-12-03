import { expect, test } from 'bun:test';
import { requireUsdPrice, USD_CHECKOUT_OPTIONS } from '../supabase/functions/_shared/checkoutCurrency';

test('checkout uses USD without automatic currency conversion', () => {
  expect(USD_CHECKOUT_OPTIONS.currency).toBe('usd');
  expect(USD_CHECKOUT_OPTIONS.adaptive_pricing.enabled).toBe(false);
});

test('only USD catalog prices are accepted', () => {
  expect(() => requireUsdPrice('usd')).not.toThrow();
  expect(() => requireUsdPrice('eur')).toThrow('must be priced in USD');
});