import { useEffect, useSyncExternalStore } from 'react';
import { loadLastMode, saveLastMode } from '../lib/storage';

/** The three study modes. The last one visited is remembered. */
export type ModeRoute = '/learn' | '/practise' | '/explore';

/** Every route the app has. '/' is the landing page. */
export type RoutePath = '/' | ModeRoute | '/about';

export const MODE_ROUTES: readonly ModeRoute[] = ['/learn', '/practise', '/explore'];
export const ALL_ROUTES: readonly RoutePath[] = ['/', ...MODE_ROUTES, '/about'];

export function isModeRoute(path: RoutePath): path is ModeRoute {
  return (MODE_ROUTES as readonly string[]).includes(path);
}

/** The href to put on a link to a route, for example `routeHref('/learn')` is `#/learn`. */
export function routeHref(path: RoutePath): string {
  return `#${path}`;
}

export interface ResolvedRoute {
  /** The route to render now. */
  path: RoutePath;
  /** When set, the address bar should be replaced with this route (no history entry). */
  redirectTo?: RoutePath;
}

/**
 * Turns a location hash into a route.
 * - `#/` (explicit) is the landing page and is never redirected.
 * - An empty hash, `#`, or an unknown hash goes to `lastMode` if there is one, else the landing page.
 * - Trailing slashes are ignored (`#/learn/` is `#/learn`).
 */
export function resolveHash(hash: string, lastMode: ModeRoute | null): ResolvedRoute {
  const cleaned = hash.replace(/^#/, '');
  if (cleaned === '/') return { path: '/' };

  const trimmed = cleaned.length > 1 ? cleaned.replace(/\/+$/, '') : cleaned;
  const known = ALL_ROUTES.find((route) => route === trimmed);
  if (known) {
    return trimmed === cleaned ? { path: known } : { path: known, redirectTo: known };
  }

  if (lastMode) return { path: lastMode, redirectTo: lastMode };
  return { path: '/', redirectTo: '/' };
}

/** Moves to a route. Pass `{ replace: true }` to leave no history entry. */
export function navigate(path: RoutePath, options: { replace?: boolean } = {}): void {
  if (options.replace) {
    window.location.replace(routeHref(path));
  } else {
    window.location.hash = path;
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function readHash(): string {
  return window.location.hash;
}

/**
 * The current route. Re-renders on back, forward and link clicks. Applies the first-visit
 * rules: it replaces an empty or unknown hash with the last mode (or the landing page) and
 * remembers each mode the user enters.
 */
export function useRoute(): RoutePath {
  const hash = useSyncExternalStore(subscribe, readHash, () => '');
  const { path, redirectTo } = resolveHash(hash, loadLastMode());

  useEffect(() => {
    if (redirectTo) navigate(redirectTo, { replace: true });
  }, [redirectTo]);

  useEffect(() => {
    if (isModeRoute(path)) saveLastMode(path);
  }, [path]);

  return path;
}
