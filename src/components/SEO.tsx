import { Helmet } from 'react-helmet';
import { useLocation } from 'react-router-dom';
import { resolveEditorialOg, resolvePortalOg } from '@/lib/editorialOg';

interface SEOProps {
  title: string;
  seoTitle?: string;
  description: string;
  canonical?: string;
  ogImage?: string;
  ogType?: 'website' | 'article';
  noindex?: boolean;
  article?: {
    publishedAt: string;
    author: string;
  };
}

function toAbsoluteUrl(path: string): string {
  if (path.startsWith('http')) return path;
  return `https://www.drake.fitness${path.startsWith('/') ? '' : '/'}${path}`;
}

export function resolveCanonicalUrl(pathname: string, canonical?: string): string {
  return toAbsoluteUrl(canonical ?? pathname);
}

export function SEO({
  title,
  seoTitle,
  description,
  canonical,
  ogImage = 'https://www.drake.fitness/og-image.png',
  ogType = 'website',
  noindex = false,
  article,
}: SEOProps) {
  const { pathname } = useLocation();
  const portal = resolvePortalOg(pathname);
  if (portal) {
    title = portal.title;
    seoTitle = portal.title;
    description = portal.description;
    noindex = true;
    article = undefined;
    ogType = 'website';
  }
  const canonicalUrl = resolveCanonicalUrl(pathname, canonical);
  const absoluteOgImage = toAbsoluteUrl(resolveEditorialOg(pathname, ogImage));
  // Use seoTitle for meta tags if available, otherwise fall back to title
  const metaTitle = seoTitle || title;
  const fullTitle = metaTitle.includes('Drake Fitness') ? metaTitle : `${metaTitle} | Drake Fitness`;

  return (
    <Helmet>
      {/* Primary Meta Tags */}
      <title>{fullTitle}</title>
      <meta name="title" content={fullTitle} />
      <meta name="description" content={description} />
      <link rel="canonical" href={canonicalUrl} />
      {noindex && <meta name="robots" content="noindex, nofollow" />}

      {/* Open Graph / Facebook */}
      <meta property="og:type" content={ogType} />
      <meta property="og:url" content={canonicalUrl} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={absoluteOgImage} />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={fullTitle} />

      {/* Twitter */}
      <meta property="twitter:card" content="summary_large_image" />
      <meta property="twitter:url" content={canonicalUrl} />
      <meta property="twitter:title" content={fullTitle} />
      <meta property="twitter:description" content={description} />
      <meta property="twitter:image" content={absoluteOgImage} />

      {/* Article Meta (if applicable) */}
      {article && <meta property="article:published_time" content={article.publishedAt} />}
      {article && <meta property="article:author" content={article.author} />}
    </Helmet>
  );
}
