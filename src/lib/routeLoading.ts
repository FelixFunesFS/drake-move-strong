/**
 * How screens load on demand, in one place: `lazyRoute` turns a loader into a route, `prefetchRoute` downloads a
 * screen before it is opened, and `useRouteLoading` drives the thin progress bar while a navigation waits.
 * Navigations run as React transitions (see BrowserRouter in App.tsx), so the current screen stays up until the next is ready.
 */
import { lazy, useSyncExternalStore, type ComponentType } from 'react';
import { matchPath } from 'react-router-dom';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- routes take no props; pages with optional props still fit
export type RouteLoader = () => Promise<{ default: ComponentType<any> }>;

const exact = new Map<string, RouteLoader>();
const patterns: [string, RouteLoader][] = [];
const warmed = new Map<RouteLoader, Promise<void>>();

/** Make lazily loaded screens known to `prefetchRoute`. Keys are route paths; a ":id" style path matches any value. */
export function registerRoutes<Path extends string>(routes: Record<Path, RouteLoader>): Record<Path, RouteLoader> {
  for (const [path, loader] of Object.entries<RouteLoader>(routes)) {
    if (path.includes(':')) patterns.push([path, loader]);
    else exact.set(path, loader);
  }
  return routes;
}

/** Download a screen's code without mounting it or running its queries. Addresses that are not lazy screens are ignored. */
export function prefetchRoute(pathname: string): Promise<void> {
  const loader = exact.get(pathname) ?? patterns.find(([pattern]) => matchPath(pattern, pathname))?.[1];
  if (!loader) return Promise.resolve();
  const cached = warmed.get(loader);
  if (cached) return cached;
  // A later tap or hover can retry after an interrupted network request.
  const request = loader().then(() => undefined, () => { warmed.delete(loader); });
  warmed.set(loader, request);
  return request;
}

/** Start the download as soon as a pointer, touch or keyboard focus lands on a link. One listener covers every link in the app. */
export function installIntentPrefetch(): () => void {
  const onIntent = (event: Event) => {
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (!link || link.origin !== window.location.origin || link.target === '_blank') return;
    void prefetchRoute(link.pathname);
  };
  document.addEventListener('pointerover', onIntent, { passive: true });
  document.addEventListener('focusin', onIntent);
  return () => {
    document.removeEventListener('pointerover', onIntent);
    document.removeEventListener('focusin', onIntent);
  };
}

/** A screen that is already downloaded opens at once, so the bar only appears when the wait is long enough to notice. */
const SHOW_AFTER_MS = 140;
let waiting = 0;
let visible = false;
let timer = 0;
const listeners = new Set<() => void>();

function setVisible(next: boolean) {
  if (visible === next) return;
  visible = next;
  listeners.forEach(listener => listener());
}

function track<Result>(request: Promise<Result>): Promise<Result> {
  if (++waiting === 1) timer = window.setTimeout(() => setVisible(true), SHOW_AFTER_MS);
  const settle = () => {
    if (--waiting > 0) return;
    window.clearTimeout(timer);
    setVisible(false);
  };
  request.then(settle, settle);
  return request;
}

/** React.lazy for a route. Only a navigation that is waiting on the download shows progress; prefetching stays silent. */
export const lazyRoute = (loader: RouteLoader) => lazy(() => track(loader()));

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/** True while a navigation has been waiting on a screen's code for a noticeable moment. */
export const useRouteLoading = () => useSyncExternalStore(subscribe, () => visible, () => false);
