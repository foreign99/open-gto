import { routeHref, type RoutePath } from '../shell/routes';
import { isLessonPassed, saveReturnTicket, type BasicsProgress } from './basics-progress';

/**
 * Where each "Start from the basics" button goes (plan 2.1). A screen has a list of lessons it
 * depends on; its button opens the first of them the player has not passed, or the basics home
 * when all are passed. Pure, so the tests can run it on any ladder.
 */

export type EntryScreen =
  | 'landing'
  | 'learn'
  | 'hand-detail'
  | 'practise-setup'
  | 'practise-hand'
  | 'practise-result'
  | 'practise-summary'
  | 'quick-guide';

const SEATS_AND_CHART: readonly string[] = ['seats', 'chart'];

/** Release 1. A screen with no list always opens the basics home. */
export const SCREEN_DEPENDS: Readonly<Record<EntryScreen, readonly string[]>> = {
  landing: [],
  learn: SEATS_AND_CHART,
  'hand-detail': ['chart'],
  'practise-setup': SEATS_AND_CHART,
  'practise-hand': SEATS_AND_CHART,
  'practise-result': SEATS_AND_CHART,
  'practise-summary': SEATS_AND_CHART,
  'quick-guide': [],
};

/** The lessons the drill screens depend on, for the struggle offer. */
export const DRILL_DEPENDS: readonly string[] = SEATS_AND_CHART;

export interface EntryTarget {
  href: string;
  /** The lesson being opened, or undefined for the basics home. */
  lessonId?: string;
}

/**
 * The target for a screen, or null when no lesson exists yet (the button is then not shown, so
 * it never opens an empty page).
 */
export function entryTarget(
  screen: EntryScreen,
  ladder: readonly string[],
  progress: BasicsProgress,
): EntryTarget | null {
  if (ladder.length === 0) return null;
  const lessonId = SCREEN_DEPENDS[screen].find((id) => ladder.includes(id) && !isLessonPassed(progress, id));
  return lessonId ? { href: routeHref('/basics', lessonId), lessonId } : { href: routeHref('/basics') };
}

/**
 * Stores where the player came from, so the lesson's back link lands there. The basics home has
 * no ticket: it always offers its own way back, and the browser's Back button works as well.
 */
export function rememberReturn(target: EntryTarget, route: RoutePath, label: string): void {
  if (target.lessonId) saveReturnTicket(target.lessonId, route, label);
}

/** `rememberReturn` with the route and label fixed, for a link that always comes from one screen. */
export function returnTo(route: RoutePath, label: string): (target: EntryTarget) => void {
  return (target) => rememberReturn(target, route, label);
}
