import { describe, expect, it } from 'bun:test';
import { campaignLink, campaignText, createMoveKit, createIntroKit } from '../src/components/admin/promo/campaignKits';

describe('Campaign kit policy', () => {
  it('offers exactly two free classes over 30 days', () => {
    for (const kit of [createMoveKit(), createIntroKit()]) {
      expect(kit.offer.classes).toBe(2);
      expect(kit.offer.price).toBe(0);
      expect(kit.offer.duration).toBe('30 days');
    }
  });
  it('keeps the 50 percent offer as a first-month follow-up', () => {
    const kit = createIntroKit();
    expect(kit.offer.upsell.price).toBe(125);
    expect(kit.offer.upsell.originalPrice).toBe(250);
    expect(kit.offer.upsell.price / kit.offer.upsell.originalPrice).toBe(0.5);
    expect(kit.offer.upsell.window).toBe('7 days after 2nd class');
  });
  it('uses only canonical public landing pages with channel-specific attribution', () => {
    for (const id of ['studio-move', 'free-intro'] as const) {
      const url = new URL(campaignLink(id, 'ads', 'two-free'));
      expect(url.origin).toBe('https://www.drake.fitness');
      expect(url.pathname).toBe('/intro');
      expect(url.searchParams.get('utm_campaign')).toBe(id);
      expect(url.searchParams.get('utm_medium')).toBe('paid_social');
      expect(url.searchParams.get('utm_content')).toBe('two-free');
      expect(new URL(campaignLink(id, 'google')).searchParams.get('utm_source')).toBe('google');
    }
  });
  it('exports both distinct campaign briefs without reusing mutable drafts', () => {
    const first = createMoveKit();
    first.copy.email = 'Edited';
    expect(createMoveKit().copy.email).not.toBe('Edited');
    expect(createIntroKit().id).toBe('free-intro');
    expect(campaignText(first)).not.toBe(campaignText(createMoveKit()));
  });
});