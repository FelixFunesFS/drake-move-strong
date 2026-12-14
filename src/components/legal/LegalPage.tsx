import type { ReactNode } from 'react';
import { SEO } from '@/components/SEO';

interface LegalPageProps {
  title: string;
  description: string;
  path: '/terms' | '/privacy' | '/accessibility';
  children: ReactNode;
}

/** Stable public-document layout. Legal dates are deliberate version dates, never the visitor's clock. */
export default function LegalPage({ title, description, path, children }: LegalPageProps) {
  return (
    <>
      <SEO title={title} description={description} canonical={`https://www.drake.fitness${path}`} />
      <main className="bg-background py-14 md:py-20">
        <div className="container mx-auto px-4">
          <article className="mx-auto max-w-3xl">
            <header className="mb-10 border-b pb-8">
              <p className="section-eyebrow text-primary">DRAKE FITNESS</p>
              <h1 className="mt-2 font-hero text-4xl uppercase leading-tight md:text-5xl">{title}</h1>
              <p className="mt-4 text-sm text-muted-foreground">Last updated: December 14, 2026</p>
            </header>
            <div className="prose max-w-none space-y-8 leading-relaxed text-foreground prose-headings:font-heading prose-headings:text-foreground prose-a:text-primary prose-strong:text-foreground">
              {children}
            </div>
          </article>
        </div>
      </main>
    </>
  );
}
