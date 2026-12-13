import { isLessonIdSyntax } from '@schema/lesson.types';
import { isSpotIdSyntax } from '@schema/spots.types';
import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { isLessonId } from '../lib/basics';
import { currentSpotId } from '../lib/spot-renames';
import { loadLastMode, saveLastMode } from '../lib/storage';

/** The three study modes. The last one visited is remembered. */
export type ModeRoute = '/learn' | '/practice' | '/explore';

/**
 * Every page the app has. '/' is the landing page. '/basics' is the lessons: the list at
 * `#/basics` and one lesson at `#/basics/<lessonId>`. It is not a mode, so a returning
 * visitor never lands in a lesson. '/spots' is the common spots, built the same way: the list at
 * `#/spots` and one spot at `#/spots/<spotId>`. It sits under Learn and is not a mode.
 */
export type RoutePath = '/' | ModeRoute | '/about' | '/next' | '/work' | '/basics' | '/hands' | '/spots';

/**
 * A page plus its parameter: the lesson id on a lesson page, and on the hands page either
 * 'new' (the entry screen) or the id of a saved hand (its replay).
 */
export interface Route {
  path: RoutePath;
  param?: string;
}

export const MODE_ROUTES: readonly ModeRoute[] = ['/learn', '/practice', '/explore'];
export const ALL_ROUTES: readonly RoutePath[] = ['/', ...MODE_ROUTES, '/about', '/next', '/work', '/basics', '/hands', '/spots'];

const LESSON_PREFIX = '/basics/';
const HANDS_PREFIX = '/hands/';
const SPOTS_PREFIX = '/spots/';
/** The parameter of `#/hands/new`. */
export const NEW_HAND_PARAM = 'new';
/** What a saved hand's id may look like (the record's own rule). */
const HAND_ID = /^[A-Za-z0-9_-]{1,64}$/;
/** The first part of the parameter of `#/learn/raise` and `#/practice/raise`: the facing-a-raise charts. */
export const VS_RAISE_PARAM = 'raise';
/** What a chart id in an address may look like. Whether the chart exists is the screen's question. */
const CHART_ID = /^[A-Za-z0-9._+-]{1,120}$/;
/** No real address is this long; refusing early keeps the slash-trimming below cheap. */
const MAX_HASH_LENGTH = 512;

/** The parameter of `#/learn/library`: the preflop library, which walks a hand seat by seat. Its line sits in the query after a `?`. */
export const LIBRARY_PARAM = 'library';

/** The parameter of `#/learn/hand`: "Play a hand", one six-player hand played seat by seat. */
export const HAND_PLAY_PARAM = 'hand';

/** The parameter that opens the facing-a-raise screens, with a chart id when one is given. */
export function vsRaiseParam(chartId?: string): string {
  return chartId ? `${VS_RAISE_PARAM}/${chartId}` : VS_RAISE_PARAM;
}

/** True when a Learn or Practice parameter is for the facing-a-raise screens; `chartId` is the id after it, if any. */
export function parseVsRaiseParam(param: string | undefined): { isVsRaise: boolean; chartId?: string } {
  if (param === VS_RAISE_PARAM) return { isVsRaise: true };
  if (param?.startsWith(`${VS_RAISE_PARAM}/`)) return { isVsRaise: true, chartId: param.slice(VS_RAISE_PARAM.length + 1) };
  return { isVsRaise: false };
}

/** The parameter of `#/practice/spot/<chart id>`: "Drill one spot", the drill for a single chart. */
export const SPOT_DRILL_PARAM = 'spot';

/** The parameter that opens the drill for one chart. */
export function spotDrillParam(chartId: string): string {
  return `${SPOT_DRILL_PARAM}/${chartId}`;
}

/** The chart id in a "Drill one spot" parameter, or undefined when the parameter is for another page. */
export function parseSpotDrillParam(param: string | undefined): string | undefined {
  return param?.startsWith(`${SPOT_DRILL_PARAM}/`) ? param.slice(SPOT_DRILL_PARAM.length + 1) : undefined;
}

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
  const raw = hash.replace(/^#/, '');
  if (raw.length > MAX_HASH_LENGTH) return fallbackRoute(lastMode);
  // Only the preflop library keeps a query (its line) after the route.
  const cleaned = raw.startsWith(`/learn/${LIBRARY_PARAM}?`) ? raw.slice(0, raw.indexOf('?')) : raw;
  if (cleaned === '/') return { path: '/' };
  if (LEGACY_PRACTICE.test(cleaned)) return redirectedLegacyPractice(cleaned, lastMode, isLesson);

  const trimmed = cleaned.length > 1 ? cleaned.replace(/\/+$/, '') : cleaned;
  const known = ALL_ROUTES.find((route) => route === trimmed);
  if (known) {
    return trimmed === cleaned ? { path: known } : { path: known, redirectTo: known };
  }
  if (trimmed.startsWith(LESSON_PREFIX)) return resolveLesson(cleaned, trimmed, isLesson);
  if (trimmed.startsWith(HANDS_PREFIX)) return resolveHands(cleaned, trimmed);
  if (trimmed.startsWith(SPOTS_PREFIX)) return resolveSpot(cleaned, trimmed);
  const vsRaise = resolveVsRaise(cleaned, trimmed);
  if (vsRaise) return vsRaise;
  const spotDrill = resolveSpotDrill(cleaned, trimmed);
  if (spotDrill) return spotDrill;
  if (trimmed === `/learn/${LIBRARY_PARAM}`) {
    return trimmed === cleaned ? { path: '/learn', param: LIBRARY_PARAM } : { path: '/learn', param: LIBRARY_PARAM, redirectTo: '/learn', redirectParam: LIBRARY_PARAM };
  }

  if (trimmed === `/learn/${HAND_PLAY_PARAM}`) {
    return trimmed === cleaned ? { path: '/learn', param: HAND_PLAY_PARAM } : { path: '/learn', param: HAND_PLAY_PARAM, redirectTo: '/learn', redirectParam: HAND_PLAY_PARAM };
  }

  return fallbackRoute(lastMode);
}

/** Old links spelled Practice the British way: `#/practise`, `#/practise/raise`, `#/practise/spot/<id>`. */
const LEGACY_PRACTICE = /^\/practise(?=\/|$)/;

/** An old `#/practise...` address resolves like the new one, and the address bar is replaced with it. */
function redirectedLegacyPractice(cleaned: string, lastMode: ModeRoute | null, isLesson: (id: string) => boolean): ResolvedRoute {
  const resolved = resolveHash(cleaned.replace(LEGACY_PRACTICE, '/practice'), lastMode, isLesson);
  if (resolved.redirectTo) return resolved;
  return { ...resolved, redirectTo: resolved.path, redirectParam: resolved.param };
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

/**
 * `#/spots/<spotId>` is a spot when the id could be one. Whether the spot exists is the
 * screen's question, so this file does not have to load the spots to answer.
 */
function resolveSpot(cleaned: string, trimmed: string): ResolvedRoute {
  const id = trimmed.slice(SPOTS_PREFIX.length);
  if (!isSpotIdSyntax(id)) return { path: '/spots', redirectTo: '/spots' };
  const current = currentSpotId(id);
  if (trimmed === cleaned && current === id) return { path: '/spots', param: id };
  return { path: '/spots', param: current, redirectTo: '/spots', redirectParam: current };
}

/** `#/hands/new` and `#/hands/<id>` are pages; any other address under `#/hands/` goes to the list. */
function resolveHands(cleaned: string, trimmed: string): ResolvedRoute {
  const param = trimmed.slice(HANDS_PREFIX.length);
  if (!HAND_ID.test(param)) return { path: '/hands', redirectTo: '/hands' };
  if (trimmed === cleaned) return { path: '/hands', param };
  return { path: '/hands', param, redirectTo: '/hands', redirectParam: param };
}

/**
 * `#/learn/raise`, `#/learn/raise/<chart id>` and the same under `#/practice`. An id that could
 * not be a chart id goes to the screen without one; an id that is well formed but names no ready
 * chart is the screen's to answer ("not available").
 */
function resolveVsRaise(cleaned: string, trimmed: string): ResolvedRoute | null {
  for (const path of ['/learn', '/practice'] as const) {
    const base = `${path}/${VS_RAISE_PARAM}`;
    if (trimmed === base) return trimmed === cleaned ? { path, param: VS_RAISE_PARAM } : { path, param: VS_RAISE_PARAM, redirectTo: path, redirectParam: VS_RAISE_PARAM };
    if (!trimmed.startsWith(`${base}/`)) continue;
    const id = trimmed.slice(base.length + 1);
    if (!CHART_ID.test(id)) return { path, param: VS_RAISE_PARAM, redirectTo: path, redirectParam: VS_RAISE_PARAM };
    const param = vsRaiseParam(id);
    return trimmed === cleaned ? { path, param } : { path, param, redirectTo: path, redirectParam: param };
  }
  return null;
}

/**
 * `#/practice/spot/<chart id>`. An id that could not be a chart id goes to Practice; one that is
 * well formed but names no chart is the screen's to answer ("not available").
 */
function resolveSpotDrill(cleaned: string, trimmed: string): ResolvedRoute | null {
  const base = `/practice/${SPOT_DRILL_PARAM}/`;
  if (!trimmed.startsWith(base)) return null;
  const id = trimmed.slice(base.length);
  if (!CHART_ID.test(id)) return { path: '/practice', redirectTo: '/practice' };
  const param = spotDrillParam(id);
  return trimmed === cleaned ? { path: '/practice', param } : { path: '/practice', param, redirectTo: '/practice', redirectParam: param };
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
