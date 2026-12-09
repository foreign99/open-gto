import type { LessonLink } from '@schema/lesson.types';
import { routeHref, type RoutePath } from '../shell/routes';
import type { ReturnTicket } from './basics-progress';
import { lessonAfter, type Rung } from './ladder';

/** A link on the lesson screen. `usesTicket` means following it spends the return ticket. */
export interface NavTarget {
  href: string;
  label: string;
  usesTicket: boolean;
}

const BASICS_HOME: NavTarget = { href: routeHref('/basics'), label: 'Back to the basics', usesTicket: false };
const ALL_LESSONS: NavTarget = { href: routeHref('/basics'), label: 'All lessons', usesTicket: false };

/** "your drill, hand 7 of 20" is "your drill" on the big button, where the count would be noise. */
function shortLabel(label: string): string {
  return label.split(',')[0].trim();
}

/** The back link at the top left: the screen the player came from, or the basics home. */
export function backTarget(ticket: ReturnTicket | null): NavTarget {
  if (!ticket) return BASICS_HOME;
  return { href: routeHref(ticket.route), label: `Back to ${ticket.label}`, usesTicket: true };
}

/**
 * The buttons of the done screen. With a ticket the main one goes back to where the player came
 * from. Without one the player came from the basics home, so it offers the next lesson that is
 * ready, or the lesson list when there is none.
 */
export function finishTargets(
  ticket: ReturnTicket | null,
  rungs: readonly Rung[],
  lessonId: string,
): { main: NavTarget; all?: NavTarget } {
  if (ticket) {
    const main = { href: routeHref(ticket.route), label: `Back to ${shortLabel(ticket.label)}`, usesTicket: true };
    return { main, all: ALL_LESSONS };
  }
  const next = lessonAfter(rungs, lessonId);
  if (!next) return { main: ALL_LESSONS };
  return { main: { href: routeHref('/basics', next.id), label: `Next: ${next.title}`, usesTicket: false }, all: ALL_LESSONS };
}

/** Where a text step's link goes: the address, the section the page opens at, and its words. */
export interface StepLinkTarget {
  href: string;
  section: string;
  label: string;
}

const STEP_LINKS: Readonly<Record<LessonLink, { route: RoutePath; section: string; label: string }>> = {
  'about-charts': { route: '/about', section: 'about-charts', label: 'About these charts' },
};

export function stepLinkTarget(link: LessonLink): StepLinkTarget {
  const { route, section, label } = STEP_LINKS[link];
  return { href: routeHref(route), section, label };
}
