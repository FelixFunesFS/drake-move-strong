export const USD_CHECKOUT_OPTIONS = {
  currency: 'usd',
  adaptive_pricing: { enabled: false },
} as const;

export function requireUsdPrice(currency: string) {
  if (currency.toLowerCase() !== 'usd') throw new Error('Drake Fitness memberships must be priced in USD.');
}