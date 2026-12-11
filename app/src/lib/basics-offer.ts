import { isCorrect, type Attempt, type Grade } from './drill';
import { isLessonPassed, type BasicsProgress } from './basics-progress';

/**
 * When the drill offers "Start from the basics" by itself (plan 2.2). Pure: the caller passes
 * everything it knows, including the clock, so the tests can run any case.
 */

/** The offer needs this many misses among the last `WINDOW` first attempts. */
export const OFFER_MISSES = 3;
export const OFFER_WINDOW = 5;
/** After "Not now" the offer stays away this long. */
export const OFFER_PAUSE_MS = 7 * 24 * 60 * 60 * 1000;
/** After this many "Not now" answers in total it never comes back. */
export const OFFER_MAX_DISMISSALS = 2;

export interface StruggleOfferInput {
  progress: BasicsProgress;
  /** Ids of the lessons that exist, in ladder order. */
  ladder: readonly string[];
  /** The lessons this screen depends on. */
  dependsOn: readonly string[];
  /** True once the offer has been shown, taken or dismissed in this drill session. */
  offerShown: boolean;
  /** Grades of the first attempts in this session, in the order they were answered. */
  firstAttempts: readonly Grade[];
  /** Milliseconds since the epoch. */
  now: number;
}

/** True while a "Not now" is recent. A time in the future or an unreadable one does not count. */
function isPaused(lastDismissedAt: string | null, now: number): boolean {
  if (lastDismissedAt === null) return false;
  const age = now - Date.parse(lastDismissedAt);
  return Number.isFinite(age) && age >= 0 && age < OFFER_PAUSE_MS;
}

/** True when a lesson this screen depends on exists and has not been passed. */
export function hasUnpassedDependency(
  progress: BasicsProgress,
  ladder: readonly string[],
  dependsOn: readonly string[],
): boolean {
  return dependsOn.some((id) => ladder.includes(id) && !isLessonPassed(progress, id));
}

/** The grades of the first attempts, in order. A second look at a missed hand is not counted (plan 2.2). */
export function firstAttemptGrades(attempts: readonly Pick<Attempt, 'attemptNo' | 'grade'>[]): Grade[] {
  return attempts.filter((attempt) => attempt.attemptNo === 1).map((attempt) => attempt.grade);
}

/** How many of the last five first attempts were misses. */
export function missesInWindow(firstAttempts: readonly Grade[]): number {
  return firstAttempts.slice(-OFFER_WINDOW).filter((grade) => !isCorrect(grade)).length;
}

/** Case B: three of the last five first attempts were misses. At most once per drill session. */
export function canShowStruggleOffer(input: StruggleOfferInput): boolean {
  const { progress, ladder, dependsOn, offerShown, firstAttempts, now } = input;
  if (offerShown) return false;
  if (progress.offer.dismissed >= OFFER_MAX_DISMISSALS) return false;
  if (isPaused(progress.offer.lastDismissedAt, now)) return false;
  if (!hasUnpassedDependency(progress, ladder, dependsOn)) return false;
  return missesInWindow(firstAttempts) >= OFFER_MISSES;
}

export interface FirstDrillInput {
  /** True when the player has stored drill answers. */
  hasAnswers: boolean;
  progress: BasicsProgress;
  ladder: readonly string[];
}

/** Case A: a first visit to the drill, before any answer and before any lesson was opened. */
export function canShowFirstDrillNote({ hasAnswers, progress, ladder }: FirstDrillInput): boolean {
  return ladder.length > 0 && !hasAnswers && !progress.opened;
}
