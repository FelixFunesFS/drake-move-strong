import { expect, test } from "bun:test";
import fs from "fs";
import path from "path";
import { buildRouteMetaHtml, type StaticOgEntry } from "../src/lib/staticOgHtml";
import manifest from "../src/data/editorial-og.json";

const templateHtml = fs.readFileSync(path.resolve(import.meta.dir, "../index.html"), "utf8");

test("every non-root editorial route generates a unique og:image, title, and canonical URL", () => {
  const nonRoot = (manifest as StaticOgEntry[]).filter((entry) => entry.path !== "/" && !entry.noindex);
  expect(nonRoot.length).toBe(29);

  const seenImages = new Set<string>();
  const seenCanonicals = new Set<string>();

  for (const entry of nonRoot) {
    const html = buildRouteMetaHtml(templateHtml, entry);
    const expectedCanonical = `https://www.drake.fitness${entry.path}`;
    const expectedImage = new URL(entry.imageUrl, "https://www.drake.fitness").toString();

    expect(html).toContain(`<link rel="canonical" href="${expectedCanonical}" />`);
    expect(html).toContain(`<meta property="og:url" content="${expectedCanonical}" />`);
    expect(html).toContain(`<meta property="og:image" content="${expectedImage}" />`);
    expect(html).toContain(`<meta name="twitter:image" content="${expectedImage}" />`);
    expect(html).toContain(
      entry.path.startsWith("/insights/")
        ? `<meta property="og:type" content="article" />`
        : `<meta property="og:type" content="website" />`,
    );

    seenImages.add(entry.imageUrl);
    seenCanonicals.add(expectedCanonical);
  }

  expect(seenImages.size).toBe(29);
  expect(seenCanonicals.size).toBe(29);
});

test('protected direct links expose only generic portal metadata and stay out of indexing', () => {
  for (const root of ['/member', '/coach', '/admin']) {
    const entry = (manifest as StaticOgEntry[]).find(item => item.path === root);
    if (!entry) throw new Error('Missing portal card: ' + root);
    const html = buildRouteMetaHtml(templateHtml, { ...entry, path: root + '/dashboard' });
    expect(entry.noindex).toBe(true);
    expect(html).toContain('<meta name="robots" content="noindex, nofollow" />');
    expect(html).toContain(`content="${new URL(entry.imageUrl, "https://www.drake.fitness").toString()}"`);
  }
});

test("escapes HTML special characters in titles and descriptions", () => {
  const html = buildRouteMetaHtml(templateHtml, {
    path: "/test-escape",
    title: `Strength & "Mobility" <Guide>`,
    description: `Train 'smart' & stay pain-free.`,
    imageUrl: "https://example.com/card.jpg",
  });

  expect(html).toContain("<title>Strength &amp; &quot;Mobility&quot; &lt;Guide&gt; | Drake Fitness</title>");
  expect(html).toContain(`content="Train &#39;smart&#39; &amp; stay pain-free."`);
});
test('search metadata uses the page SEO title without replacing the artwork headline', () => {
  const entry = (manifest as StaticOgEntry[]).find(item => item.path === '/try-free-charleston');
  if (!entry) throw new Error('Missing intro card');
  const html = buildRouteMetaHtml(templateHtml, entry);
  expect(html).toContain('<title>Try 2 Classes Free — Beginner Strength &amp; Mobility | West Ashley, Charleston | Drake Fitness</title>');
  expect(html).not.toContain('Explore Drake Fitness classes and manage your member bookings');
});