import { clearFoldHands, clearRaiseHands, closeHands, mixedHands, raisePercent } from '@schema/chart-hands';
import type { GridFindAnswer, HandKind, LessonGrid } from '@schema/lesson.types';
import type { HandFrequencies, Seat, TableFormat } from '@schema/preflop.types';
import { classifyOpen } from './charts';
import { assignSuits, makeRng, type CardFace } from './drill';
import { OPEN_STATE_LABEL } from './open-state-style';
import { formatPercent, handName, openingSeats } from './preflop';

/**
 * The pure parts of the lesson grid widgets: which seat's chart is drawn, which hands are right,
 * and the hand a raise-or-fold question deals. Nothing here draws anything, so it is tested
 * without a screen.
 */

type ChartHands = Readonly<Record<string, HandFrequencies>>;

const FALLBACK_SEAT: Seat = 'CO';

/**
 * The seat whose chart is drawn. `player` is the seat last used on Learn, if the table size has
 * that seat, otherwise the cutoff. A named seat is used as written.
 */
export function gridSeat(grid: LessonGrid, format: TableFormat, learnSeat: Seat | undefined): Seat {
  if (grid.seat !== 'player') return grid.seat;
  return learnSeat !== undefined && openingSeats(format).includes(learnSeat as never) ? learnSeat : FALLBACK_SEAT;
}

/** What the name of a hand says about it: a pair, suited or offsuit. */
export function nameKindOf(hand: string): 'pair' | 'suited' | 'offsuit' {
  if (hand.length === 2) return 'pair';
  return hand.endsWith('s') ? 'suited' : 'offsuit';
}

/** True when this hand is one the step asks for. Chart kinds need the chart of the drawn seat. */
export function isHandOfKind(kind: HandKind, hand: string, hands: ChartHands | undefined): boolean {
  if (kind === 'mixed') return hands !== undefined && mixedHands(hands).includes(hand);
  if (kind === 'close') return hands !== undefined && closeHands(hands).includes(hand);
  return nameKindOf(hand) === kind;
}

/** The hands to find one after the other, or null when the answer is any hand of a kind. */
export function namedHands(answer: GridFindAnswer): readonly string[] | null {
  return 'hands' in answer ? answer.hands : null;
}

/** "AKs is raised 62% of the time." or "AKs is a close decision." for the kinds that read a chart. */
export function kindNote(kind: HandKind, hand: string, frequencies: HandFrequencies | undefined): string | undefined {
  if (!frequencies) return undefined;
  if (kind === 'mixed') return `${hand} is raised ${formatPercent(raisePercent(frequencies))} of the time.`;
  if (kind === 'close') return `${hand} is a close decision: raising and folding are worth almost the same.`;
  return undefined;
}

/** What a tapped hand says on a chart: its name, what the chart does with it and how often. */
export function handReadout(hand: string, frequencies: HandFrequencies | undefined, showClose: boolean): string {
  if (!frequencies) return handName(hand);
  const pct = raisePercent(frequencies);
  const state = OPEN_STATE_LABEL[classifyOpen(pct)];
  const share = pct > 0 && pct < 100 ? ` (${formatPercent(pct)})` : '';
  const close = showClose && frequencies.close === true ? ' A close decision: either choice is fine.' : '';
  return `${handName(hand)}: ${state}${share}.${close}`;
}

export type ReadAnswer = 'raise' | 'fold';

export interface ReadHand {
  hand: string;
  faces: [CardFace, CardFace];
  answer: ReadAnswer;
}

/**
 * Deals the hand of a raise-or-fold question from the hands the chart is sure about, and only
 * those (see schema/chart-hands.ts): a close hand or a mix never gets asked, so the answer
 * cannot disagree with the grid. Returns null unless the chart has clear hands of both kinds.
 */
export function drawReadHand(hands: ChartHands, random: () => number = Math.random): ReadHand | null {
  const pools = { raise: clearRaiseHands(hands), fold: clearFoldHands(hands) };
  if (pools.raise.length === 0 || pools.fold.length === 0) return null;
  const answer: ReadAnswer = random() < 0.5 ? 'raise' : 'fold';
  const pool = pools[answer];
  const hand = pool[Math.floor(random() * pool.length)];
  const faces = assignSuits(hand, makeRng(Math.floor(random() * 0x7fffffff)));
  return { hand, faces, answer };
}

/** True when the hand is one a raise-or-fold question may deal on this chart. */
export function isClearHand(hands: ChartHands, hand: string): boolean {
  return clearRaiseHands(hands).includes(hand) || clearFoldHands(hands).includes(hand);
}
