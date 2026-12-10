import { expect, test } from 'bun:test';
import { STUDIO_ADDRESS, STUDIO_LOCATION, STUDIO_MAP_URL, STUDIO_MAP_EMBED_URL } from '../src/data/studioLocation';
import { localBusinessSchema } from '../src/components/StructuredData';

test('the relocated studio address is 95 Tall Oak Ave, Suite 102, Charleston, SC 29407', () => {
  expect(STUDIO_ADDRESS).toBe('95 Tall Oak Ave, Suite 102, Charleston, SC 29407');
  expect(localBusinessSchema.address).toEqual({ '@type': 'PostalAddress', ...STUDIO_LOCATION });
});
test('maps resolve the new full address without an unverified coordinate pin', () => {
  expect(new URL(STUDIO_MAP_URL).searchParams.get('query')).toBe('Drake Fitness, 95 Tall Oak Ave, Suite 102, Charleston, SC 29407');
  expect(new URL(STUDIO_MAP_EMBED_URL).searchParams.get('q')).toBe('Drake Fitness, 95 Tall Oak Ave, Suite 102, Charleston, SC 29407');
  expect('geo' in localBusinessSchema).toBe(false);
});
