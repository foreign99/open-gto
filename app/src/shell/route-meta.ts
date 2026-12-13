import { useEffect } from 'react';
import {
  HAND_PLAY_PARAM,
  LIBRARY_PARAM,
  NEW_HAND_PARAM,
  parseSpotDrillParam,
  parseVsRaiseParam,
  type Route,
} from './routes';

export const HOME_DESCRIPTION =
  'GTO Libre: solver charts for which hands to raise from each seat at six-player and nine-player cash tables, and a drill to practice them. Free to use.';

/** Returns a concise meta description (under 155 characters) for the current in-app route. */
export function routeDescription(route: Route): string {
  const vsRaise = parseVsRaiseParam(route.param);
  if (route.path === '/learn') {
    if (vsRaise.isVsRaise) {
      return 'Facing-a-raise and three-bet charts for six-player 100bb cash tables (in review). Free to use in your browser.';
    }
    if (route.param === LIBRARY_PARAM) {
      return 'Step through a six-player 100bb preflop hand seat by seat, from opening raises to facing a three-bet (in review).';
    }
    if (route.param === HAND_PLAY_PARAM) {
      return 'Play through one six-player 100bb preflop hand seat by seat and see each seat range as the action unfolds.';
    }
    return 'Solver preflop opening charts for six-player and nine-player 100bb cash tables, by seat and raise size. Free to use.';
  }
  if (route.path === '/practice') {
    if (parseSpotDrillParam(route.param) !== undefined) {
      return 'Drill one preflop chart hand by hand and review every missed hand at the end. Free to use, no account needed.';
    }
    if (vsRaise.isVsRaise) {
      return 'Practice facing a raise and facing a three-bet at six-player 100bb cash tables (charts in review). Free to use.';
    }
    return 'Practice preflop opening ranges for six-player and nine-player 100bb cash tables with instant solver feedback. Free to use.';
  }
  if (route.path === '/explore') {
    return 'Explore 100 solved flops across four cash matchups in your browser, with action frequencies by hand. Free to use.';
  }
  if (route.path === '/basics') {
    return 'Short interactive poker lessons covering table seats, acting order, and how to read a 13 by 13 range chart. Free to use.';
  }
  if (route.path === '/spots') {
    return 'Walk through common flop and turn spots solved with GTO Libre ranges, with clear explanations for each choice.';
  }
  if (route.path === '/hands') {
    if (route.param === NEW_HAND_PARAM) {
      return 'Enter or paste a poker hand to save and step through street by street in your browser. No account needed.';
    }
    return 'Save and replay poker hands street by street in your browser with the GTO Libre hand history tool. Free to use.';
  }
  if (route.path === '/about') {
    return 'How GTO Libre computes its poker charts, what the simplified model assumes, where it is weak, and how it is checked.';
  }
  if (route.path === '/next') {
    return 'What is planned next for GTO Libre, including chart calibration, facing-a-raise updates, and new study tools.';
  }
  if (route.path === '/work') {
    return 'The computing work behind GTO Libre charts: calibration rounds, flop solves, machine hours, and checks.';
  }
  return HOME_DESCRIPTION;
}

/** Keeps the document meta description in sync with the active hash route. */
export function useRouteDescription(route: Route): void {
  const description = routeDescription(route);
  useEffect(() => {
    const tag = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (tag) tag.setAttribute('content', description);
  }, [description]);
}
