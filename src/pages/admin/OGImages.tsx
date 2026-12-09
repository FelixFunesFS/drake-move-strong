import { ExternalLink } from 'lucide-react';
import editorialManifest from '@/data/editorial-og.json';
import { SearchField } from '@/components/SearchField';
import { useSearchQuery } from '@/hooks/useSearchQuery';

const SITE = 'https://www.drake.fitness';
type Entry = { path: string; title: string; imageUrl: string };
const cards = editorialManifest as Entry[];

/** Read-only gallery of the share cards crawlers actually receive (public/og). */
export default function AdminOGImages() {
  const [query, setQuery] = useSearchQuery();
  const q = query.trim().toLowerCase();
  const shown = cards.filter(c => !q || c.path.toLowerCase().includes(q) || c.title.toLowerCase().includes(q));
  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="font-hero text-2xl uppercase tracking-wide">Social previews</h1>
        <p className="text-sm text-muted-foreground max-w-prose">
          These are the exact cards shown when a page link is shared. Changes reach Facebook, iMessage and LinkedIn after you publish.
        </p>
      </header>
      <SearchField value={query} onChange={setQuery} label="Search pages" />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {shown.map(card => {
          const pageUrl = `${SITE}${card.path === '/' ? '' : card.path}`;
          return (
            <li key={card.path} className="overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-card">
              <img src={card.imageUrl} alt={`Share card for ${card.path}`} loading="lazy" width={1200} height={630} className="aspect-[1200/630] w-full object-cover" />
              <div className="flex items-center justify-between gap-3 p-3">
                <span className="min-w-0 truncate text-sm font-medium">{card.path}</span>
                <a href={`https://developers.facebook.com/tools/debug/?q=${encodeURIComponent(pageUrl)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm text-primary hover:underline">
                  Refresh on Facebook <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              </div>
            </li>
          );
        })}
      </ul>
      {!shown.length && <p className="text-sm text-muted-foreground">No pages match “{query}”.</p>}
    </div>
  );
}
