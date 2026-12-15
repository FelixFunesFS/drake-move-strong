export interface StaticOgEntry {
  path: string;
  title: string;
  seoTitle?: string;
  description: string;
  imageUrl: string;
  noindex?: boolean;
}

const SITE_ORIGIN = "https://www.drake.fitness";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatPageTitle(rawTitle: string): string {
  const trimmed = rawTitle.trim();
  if (!trimmed) return "Drake Fitness Charleston | Gym + Mobility Fitness";
  return /drake fitness/i.test(trimmed) ? trimmed : `${trimmed} | Drake Fitness`;
}

/**
 * Patches built index.html head tags for a single public route so direct-URL
 * crawlers (iMessage, Facebook, LinkedIn, Slack, X) see that page's editorial
 * social card, title, description, and canonical URL without running JS.
 */
export function buildRouteMetaHtml(
  templateHtml: string,
  entry: StaticOgEntry,
  siteOrigin = SITE_ORIGIN,
): string {
  const normalizedPath = entry.path.startsWith("/") ? entry.path : `/${entry.path}`;
  const canonicalUrl = `${siteOrigin.replace(/\/+$/, "")}${normalizedPath === "/" ? "/" : normalizedPath.replace(/\/+$/, "")}`;
  const title = escapeHtml(formatPageTitle(entry.seoTitle || entry.title));
  const description = escapeHtml(entry.description.trim());
  const rawImage = entry.imageUrl.trim();
  // Crawlers discard relative image URLs, so always publish an absolute one.
  const imageUrl = escapeHtml(/^https?:\/\//.test(rawImage) ? rawImage : `${siteOrigin.replace(/\/+$/, "")}${rawImage.startsWith("/") ? "" : "/"}${rawImage}`);
  const ogType = normalizedPath.startsWith("/insights/") ? "article" : "website";

  let html = templateHtml
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${description}" />`,
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${title}" />`,
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${description}" />`,
    )
    .replace(
      /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:type" content="${ogType}" />`,
    )
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<meta\s+name="robots"[^>]*>\s*/gi, "")
    .replace(/<meta\s+property="og:(?:url|image(?::[a-z]+)?)"[^>]*>\s*/gi, "")
    .replace(/<meta\s+name="twitter:(?:title|description|image(?::[a-z]+)?)"[^>]*>\s*/gi, "");

  const extraTags = [
    ...(entry.noindex ? ['    <meta name="robots" content="noindex, nofollow" />'] : []),
    `    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
    `    <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
    `    <meta property="og:image" content="${imageUrl}" />`,
    `    <meta property="og:image:type" content="image/jpeg" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta property="og:image:alt" content="${title}" />`,
    `    <meta name="twitter:title" content="${title}" />`,
    `    <meta name="twitter:description" content="${description}" />`,
    `    <meta name="twitter:image" content="${imageUrl}" />`,
    `    <meta name="twitter:image:alt" content="${title}" />`,
  ].join("\n");

  return html.replace(/<\/head>/i, `${extraTags}\n  </head>`);
}