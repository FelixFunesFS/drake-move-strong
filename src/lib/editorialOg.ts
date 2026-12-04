import manifest from '../data/editorial-og.json';
import portals from '../data/portal-og.json';

/** Only curated public-safe descriptions may be exposed for protected URLs. */
export function resolvePortalOg(path: string) {
  return portals.find(entry => path === entry.path || path.startsWith(entry.path + '/'));
}

/** Prefer reviewed cards; an explicit page image remains the fallback for new content. */
export function resolveEditorialOg(path: string, fallback?: string): string {
  const portal = resolvePortalOg(path);
  return manifest.find(entry => entry.path === (portal?.path || path))?.imageUrl || fallback || 'https://www.drake.fitness/og-image.png';
}