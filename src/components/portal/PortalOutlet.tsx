import { Suspense, useEffect } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { prefetchCorePortalScreens, type Portal } from '@/lib/portalScreens';
import { cn } from '@/lib/utils';

function ScreenSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('min-h-[45vh] space-y-6', className)} role="status" aria-live="polite">
      <span className="sr-only">Loading this screen…</span>
      <div className="space-y-3">
        <div className="h-4 w-32 animate-pulse rounded bg-muted" />
        <div className="h-9 w-64 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        {[0, 1, 2].map(item => <div key={item} className="h-24 animate-pulse rounded-xl bg-muted/70" />)}
      </div>
      <div className="h-36 animate-pulse rounded-xl bg-muted/70" />
    </div>
  );
}

interface PortalOutletProps {
  portal: Portal;
  className?: string;
}

/**
 * The only part of a portal shell that changes between screens. Navigations are transitions, and this one
 * Suspense boundary stays mounted, so a tab tap keeps the current screen up until the next one can paint;
 * the skeleton is only for a first load with nothing to keep. The portal's main screens download at idle time.
 */
export function PortalOutlet({ portal, className }: PortalOutletProps) {
  const { pathname } = useLocation();
  const outlet = useOutlet();

  useEffect(() => {
    const warm = () => prefetchCorePortalScreens(portal);
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(warm, { timeout: 1800 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(warm, 300);
    return () => window.clearTimeout(id);
  }, [portal]);

  return (
    <Suspense fallback={<ScreenSkeleton className={className} />}>
      {/* Opacity only: a transform here would re-anchor a screen's fixed bars while it settles. */}
      <div key={pathname} className={cn('motion-safe:animate-screen-in', className)}>{outlet}</div>
    </Suspense>
  );
}
