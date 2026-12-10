import { isLessonIdSyntax } from '@schema/lesson.types';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { isLessonId } from '../lib/basics';
import { loadLastMode, saveLastMode } from '../lib/storage';

/** The three study modes. The last one visited is remembered. */
export type ModeRoute = '/learn' | '/practise' | '/explore';

/**
 * Every page the app has. '/' is the landing page. '/basics' is the lessons: the list at
 * `#/basics` and one lesson at `#/basics/<lessonId>`. It is not a mode, so a returning
 * visitor never lands in a lesson.
 */
export type RoutePath = '/' | ModeRoute | '/about' | '/basics' | '/hands';

/**
 * A page plus its parameter: the lesson id on a lesson page, and on the hands page either
 * 'new' (the entry screen) or the id of a saved hand (its replay).
 */
export interface Route {
  path: RoutePath;
  param?: string;
}

export const MODE_ROUTES: readonly ModeRoute[] = ['/learn', '/practise', '/explore'];
export const ALL_ROUTES: readonly RoutePath[] = ['/', ...MODE_ROUTES, '/about', '/basics', '/hands'];

const LESSON_PREFIX = '/basics/';
const HANDS_PREFIX = '/hands/';
/** The parameter of `#/hands/new`. */
export const NEW_HAND_PARAM = 'new';
/** What a saved hand's id may look like (the record's own rule). */
const HAND_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** No real address is this long; refusing early keeps the slash-trimming below cheap. */
const MAX_HASH_LENGTH = 512;

export function isModeRoute(path: RoutePath): path is ModeRoute {
  return (MODE_ROUTES as readonly string[]).includes(path);
}

/**
 * The href to put on a link to a route, for example `routeHref('/learn')` is `#/learn` and
 * `routeHref('/basics', 'seats')` is `#/basics/seats`.
 */
export function routeHref(path: RoutePath, param?: string): string {
  return param === undefined ? `#${path}` : `#${path}/${param}`;
}

export interface ResolvedRoute {
  /** The page to render now. */
  path: RoutePath;
  /** The lesson id, on a lesson page. */
  param?: string;
  /** When set, the address bar should be replaced with this route (no history entry). */
  redirectTo?: RoutePath;
  /** The parameter that goes with `redirectTo`. */
  redirectParam?: string;
}

/**
 * Turns a location hash into a route.
 * - `#/` (explicit) is the landing page and is never redirected.
 * - An empty hash, `#`, or an unknown hash goes to `lastMode` if there is one, else the landing page.
 * - Trailing slashes are ignored (`#/learn/` is `#/learn`).
 * - `#/basics/<id>` is a lesson when `isLesson(id)`. Any other address under `#/basics/` goes
 *   to the lesson list, so a bad or old lesson link still lands somewhere useful.
 */
export function resolveHash(
  hash: string,
  lastMode: ModeRoute | null,
  isLesson: (id: string) => boolean = isLessonId,
): ResolvedRoute {
  const cleaned = hash.replace(/^#/, '');
  if (cleaned.length > MAX_HASH_LENGTH) return fallbackRoute(lastMode);
  if (cleaned === '/') return { path: '/' };

  const trimmed = cleaned.length > 1 ? cleaned.replace(/\/+$/, '') : cleaned;
  const known = ALL_ROUTES.find((route) => route === trimmed);
  if (known) {
    return trimmed === cleaned ? { path: known } : { path: known, redirectTo: known };
  }
  if (trimmed.startsWith(LESSON_PREFIX)) return resolveLesson(cleaned, trimmed, isLesson);
  if (trimmed.startsWith(HANDS_PREFIX)) return resolveHands(cleaned, trimmed);

  return fallbackRoute(lastMode);
}

/** The last mode if there is one, else the landing page, with the address replaced. */
function fallbackRoute(lastMode: ModeRoute | null): ResolvedRoute {
  return lastMode ? { path: lastMode, redirectTo: lastMode } : { path: '/', redirectTo: '/' };
}

function resolveLesson(cleaned: string, trimmed: string, isLesson: (id: string) => boolean): ResolvedRoute {
  const id = trimmed.slice(LESSON_PREFIX.length);
  if (!isLessonIdSyntax(id) || !isLesson(id)) return { path: '/basics', redirectTo: '/basics' };
  if (trimmed === cleaned) return { path: '/basics', param: id };
  return { path: '/basics', param: id, redirectTo: '/basics', redirectParam: id };
}

/** `#/hands/new` and `#/hands/<id>` are pages; any other address under `#/hands/` goes to the list. */
function resolveHands(cleaned: string, trimmed: string): ResolvedRoute {
  const param = trimmed.slice(HANDS_PREFIX.length);
  if (!HAND_ID.test(param)) return { path: '/hands', redirectTo: '/hands' };
  if (trimmed === cleaned) return { path: '/hands', param };
  return { path: '/hands', param, redirectTo: '/hands', redirectParam: param };
}

/** Moves to a route. Pass `{ replace: true }` to leave no history entry. */
export function navigate(path: RoutePath, options: { replace?: boolean; param?: string } = {}): void {
  if (options.replace) {
    window.location.replace(routeHref(path, options.param));
  } else {
    window.location.hash = routeHref(path, options.param).slice(1);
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
 * remembers each mode the user enters. The returned object only changes when the page or
 * its parameter does, so it is safe in an effect's dependency list.
 */
export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, readHash, () => '');
  const { path, param, redirectTo, redirectParam } = resolveHash(hash, loadLastMode());

  useEffect(() => {
    if (redirectTo) navigate(redirectTo, { replace: true, param: redirectParam });
  }, [redirectTo, redirectParam]);

  useEffect(() => {
    if (isModeRoute(path)) saveLastMode(path);
  }, [path]);

  return useMemo(() => ({ path, param }), [path, param]);
}
