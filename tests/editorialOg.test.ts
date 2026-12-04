import { expect, test } from 'bun:test';
import { resolveEditorialOg } from '../src/lib/editorialOg';
import manifest from '../public/og/manifest.json';

test('all reviewed public pages and eleven active Insights have unique registered images', () => {
  expect(manifest.length).toBe(30);
  expect(manifest.filter(entry => entry.path.startsWith('/insights/')).length).toBe(11);
  expect(new Set(manifest.map(entry => entry.path)).size).toBe(30);
  for (const entry of manifest) {
    expect(resolveEditorialOg(entry.path)).toBe(entry.imageUrl);
    expect(entry.imageUrl.includes('/editorial/')).toBe(true);
  }
});

test('new content keeps its explicit image and private routes never borrow a public page card', () => {
  expect(resolveEditorialOg('/insights/new-post', '/new-post.jpg')).toBe('/new-post.jpg');
  expect(resolveEditorialOg('/member/dashboard')).toBe('https://www.drake.fitness/og-image.png');
});