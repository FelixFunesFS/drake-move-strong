import { expect, test } from 'bun:test';
import { resolveCanonicalUrl } from '../src/components/SEO';

test('pages without an explicit canonical identify their own route on the primary domain', () => {
  expect(resolveCanonicalUrl('/classes')).toBe('https://www.drake.fitness/classes');
  expect(resolveCanonicalUrl('/')).toBe('https://www.drake.fitness/');
  expect(resolveCanonicalUrl('/insights/mobility')).toBe('https://www.drake.fitness/insights/mobility');
});

test('explicit page canonicals are preserved and relative ones become absolute', () => {
  expect(resolveCanonicalUrl('/intro', 'https://www.drake.fitness/intro')).toBe('https://www.drake.fitness/intro');
  expect(resolveCanonicalUrl('/pricing', '/pricing')).toBe('https://www.drake.fitness/pricing');
});