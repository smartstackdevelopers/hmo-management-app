/**
 * Route code is split per page. To make navigation feel instant on slow links, links ask for the
 * target page's code as soon as the browser is idle (and on hover/touch), so a click does not wait
 * for a download. routes.tsx registers the real implementation.
 */
type Prefetcher = (pathname: string) => void;

let prefetcher: Prefetcher | null = null;
const seen = new Set<string>();

export function registerRoutePrefetcher(fn: Prefetcher) {
  prefetcher = fn;
}

export function prefetchRoute(to: string) {
  if (!prefetcher || !to.startsWith("/")) return;
  const pathname = to.split(/[?#]/)[0] ?? "";
  if (!pathname || seen.has(pathname)) return;
  seen.add(pathname);
  prefetcher(pathname);
}

type IdleWindow = Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number };

export function prefetchRouteWhenIdle(to: string) {
  const w = window as IdleWindow;
  if (w.requestIdleCallback) w.requestIdleCallback(() => prefetchRoute(to), { timeout: 4000 });
  else window.setTimeout(() => prefetchRoute(to), 1500);
}