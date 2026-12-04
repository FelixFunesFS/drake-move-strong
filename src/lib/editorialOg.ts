import manifest from '../data/editorial-og.json';

/** Prefer reviewed cards; an explicit page image remains the fallback for new content. */
export function resolveEditorialOg(path: string, fallback?: string): string {
  return manifest.find(entry => entry.path === path)?.imageUrl || fallback || 'https://www.drake.fitness/og-image.png';
}