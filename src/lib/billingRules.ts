export const BOOKING_WINDOW_DAYS = 30;
export const BOOKING_CUTOFF_MINUTES = 15;

export function bookingWithinWindow(start: Date, now: Date, days = BOOKING_WINDOW_DAYS, cutoff = BOOKING_CUTOFF_MINUTES) {
  const difference = start.getTime() - now.getTime();
  return difference >= cutoff * 60_000 && difference <= days * 86_400_000;
}

export function renewalCredits(balance: number, grant: number, rollover: boolean, maximum: number) {
  return grant + (rollover ? Math.min(Math.max(balance, 0), maximum) : 0);
}

export const BILLING_OFFERS = [
  { key: 'drake_intro_free', name: '2-Class Intro Experience', price: 0, renewal: null, classes: 2, description: 'Two classes · valid for 30 days' },
  { key: 'drake_foundation_four_week', name: 'Foundation / Gold', price: 225, renewal: 225, classes: 8, description: '8 classes every 4 weeks' },
  { key: 'drake_longevity_four_week', name: 'Longevity / VIP Unlimited', price: 250, renewal: 250, classes: null, description: 'Unlimited classes every 4 weeks' },
  { key: 'drake_longevity_first_cycle', name: 'First Month Unlimited', price: 125, renewal: 250, classes: null, description: 'First 4 weeks $125 · then $250 every 4 weeks' },
] as const;