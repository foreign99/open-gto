import shippedIndex from '../content/basics/index.json';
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

/** The lists in content/basics/index.json, which the content check validates. They are not copied here. */
const INDEX_SCREENS: Readonly<Record<string, readonly string[]>> = shippedIndex.screens;
const listOf = (screen: EntryScreen): readonly string[] => INDEX_SCREENS[screen] ?? [];

/** The lessons each screen depends on. Landing and the Quick guide have none, so they always open the basics home. */
export const SCREEN_DEPENDS: Readonly<Record<EntryScreen, readonly string[]>> = {
  landing: [],
  learn: listOf('learn'),
  'hand-detail': listOf('hand-detail'),
  'practise-setup': listOf('practise-setup'),
  'practise-hand': listOf('practise-hand'),
  'practise-result': listOf('practise-result'),
  'practise-summary': listOf('practise-summary'),
  'quick-guide': [],
};

/** The lessons the drill screens depend on, for the struggle offer. */
export const DRILL_DEPENDS: readonly string[] = SCREEN_DEPENDS['practise-result'];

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
