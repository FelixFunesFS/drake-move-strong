import { useRouteLoading } from '@/lib/routeLoading';

/** A thin gold line across the top while the next screen downloads; the current screen stays in place underneath. */
export function RouteProgress() {
  const loading = useRouteLoading();
  if (!loading) return null;
  return (
    <div role="progressbar" aria-label="Loading the next screen" aria-busy="true"
      className="pointer-events-none fixed inset-x-0 top-[env(safe-area-inset-top)] z-[100] h-[3px] overflow-hidden bg-drake-gold/25">
      <div className="h-full w-1/4 animate-route-progress rounded-full bg-drake-gold motion-reduce:w-full motion-reduce:animate-none" />
    </div>
  );
}
