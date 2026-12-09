import type { HandFrequencies } from './preflop.types.ts';

/**
 * Which hands of an opening chart a lesson may ask about. One rule for the lesson widgets and
 * for the content check, so what the app draws and what the validator counts cannot differ.
 *
 * A hand is "clear" when the chart is sure about it: raised 99.5% of the time or more, or
 * 0.5% or less, and not marked close. Raise-or-fold questions use clear hands only, so the
 * answer key can never disagree with a near tie or a mix.
 */

/** Raised at least this often (percent) and not close: a clear raise. */
export const CLEAR_RAISE_PCT = 99.5;
/** Raised at most this often (percent) and not close: a clear fold. */
export const CLEAR_FOLD_PCT = 0.5;
/** A raise-or-fold question must find at least this many clear raises and this many clear folds on its chart. */
export const MIN_HANDS_PER_KIND = 5;
/**
 * A "find a mixed hand" or "find a close hand" step accepts any hand of the kind, so it only
 * needs one to exist. The solved six-seat charts have just one to three hands drawn part red
 * (UTG 2, HJ 1, CO 2, BTN 0, SB 3 at 2.5 big blinds), so a larger minimum cannot be met.
 */
export const MIN_PICK_HANDS = 1;
/** A hand is drawn part red, and called mixed, when it is raised more than this and less than `PART_RED_MAX_PCT`. */
export const PART_RED_MIN_PCT = 5;
export const PART_RED_MAX_PCT = 95;

type ChartHands = Readonly<Record<string, HandFrequencies>>;

/** How often the chart raises the hand, 0 to 100. An all-in counts as a raise when opening. */
export function raisePercent(frequencies: HandFrequencies): number {
  return Math.min(100, frequencies.raise + (frequencies.allin ?? 0));
}

function handsWhere(hands: ChartHands, test: (frequencies: HandFrequencies) => boolean): string[] {
  return Object.keys(hands).filter((hand) => test(hands[hand]));
}

const isClose = (frequencies: HandFrequencies) => frequencies.close === true;

export function clearRaiseHands(hands: ChartHands): string[] {
  return handsWhere(hands, (f) => !isClose(f) && raisePercent(f) >= CLEAR_RAISE_PCT);
}

export function clearFoldHands(hands: ChartHands): string[] {
  return handsWhere(hands, (f) => !isClose(f) && raisePercent(f) <= CLEAR_FOLD_PCT);
}

/**
 * Hands the chart mixes: raised more than 5% and less than 95% of the time. These are the
 * cells Learn draws part red, so "find a part red cell" and what the player sees agree. A hand
 * raised 97% is drawn all red and is not mixed here, though it is not "clear" either.
 */
export function mixedHands(hands: ChartHands): string[] {
  return handsWhere(hands, (f) => raisePercent(f) > PART_RED_MIN_PCT && raisePercent(f) < PART_RED_MAX_PCT);
}

/** Hands carrying the close mark. */
export function closeHands(hands: ChartHands): string[] {
  return handsWhere(hands, isClose);
}
