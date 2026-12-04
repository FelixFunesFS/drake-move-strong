import { expect, test } from 'bun:test';
import { resolveEditorialOg, resolvePortalOg } from '../src/lib/editorialOg';
import manifest from '../public/og/manifest.json';

test('all reviewed public pages and eleven active Insights have unique registered images', () => {
  expect(manifest.length).toBe(33);
  expect(manifest.filter(entry => entry.path.startsWith('/insights/')).length).toBe(11);
  expect(new Set(manifest.map(entry => entry.path)).size).toBe(33);
  for (const entry of manifest) {
    expect(resolveEditorialOg(entry.path)).toBe(entry.imageUrl);
    expect(entry.imageUrl.includes('/editorial/')).toBe(true);
  }
});

test('new content keeps its explicit image and portals use their dedicated safe cards', () => {
  expect(resolveEditorialOg('/insights/new-post', '/new-post.jpg')).toBe('/new-post.jpg');
  for (const root of ['/member', '/coach', '/admin']) {
    const card = manifest.find(entry => entry.path === root);
    expect(card).toBeDefined();
    expect(resolveEditorialOg(root + '/dashboard')).toBe(card?.imageUrl);
    expect(resolveEditorialOg(root + '/private/record-id')).toBe(card?.imageUrl);
    expect(resolvePortalOg(root + '-other')).toBeUndefined();
  }
  expect(new Set(['/member', '/coach', '/admin'].map(path => resolveEditorialOg(path))).size).toBe(3);
});