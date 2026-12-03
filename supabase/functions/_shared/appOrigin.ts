const projectId = '657753c6-fd88-4314-976e-6e827d7c1d60';
const hosts = new Set([
  'www.drake.fitness', 'drake.fitness', 'drake-move-strong.lovable.app',
  `${projectId}.lovableproject.com`,
  `project--${projectId}-dev.lovable.app`,
]);

/** Only this project's origins may receive payment return URLs. */
export function validatedAppOrigin(origin: string | null): string {
  if (!origin) throw new Error('Missing request origin');
  let url: URL;
  try { url = new URL(origin); } catch { throw new Error('Unrecognized app origin'); }
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  const preview = new RegExp(`^(?:id-preview|preview)(?:-[a-z0-9]+)?--${projectId}\\.lovable\\.app$`).test(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (!local && (url.protocol !== 'https:' || url.port || (!hosts.has(url.hostname) && !preview))) ||
      (local && !['http:', 'https:'].includes(url.protocol))) {
    throw new Error('Unrecognized app origin');
  }
  return url.origin;
}