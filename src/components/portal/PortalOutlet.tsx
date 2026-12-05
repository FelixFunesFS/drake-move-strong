import { Suspense, useEffect } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { prefetchCorePortalScreens, type Portal } from '@/lib/portalScreens';

function ScreenSkeleton() {
  return (
    <div className="min-h-[45vh] space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Loading your next screen…</span>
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
 * The only part of a portal shell that changes between screens: a short cross-fade, a skeleton while a
 * screen's code is still downloading, and an idle-time download of the portal's main screens.
 */
export function PortalOutlet({ portal, className }: PortalOutletProps) {
  const { pathname } = useLocation();
  const outlet = useOutlet();
  const reducedMotion = useReducedMotion();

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
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pathname}
        initial={reducedMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={reducedMotion ? undefined : { opacity: 0, y: -4 }}
        transition={{ duration: 0.16, ease: 'easeOut' }}
        className={className}
      >
        <Suspense fallback={<ScreenSkeleton />}>{outlet}</Suspense>
      </motion.div>
    </AnimatePresence>
  );
}
