import type { LessonFormat, LessonTable } from '@schema/lesson.types';
import type { Seat, TableFormat } from '@schema/preflop.types';
import type { CardFace, Suit } from './drill';
import { seatsIn, seatsOf, spokenSeat, unnamedSeatName } from './seat-rules';

/**
 * The model behind a lesson table: for each seat, what to draw and what to say. It is pure, so
 * the rules (a seat stays unnamed until its lesson names it, a tap step shows the blinds only
 * after the right answer, the seats before the hero are folded) are tested without a screen.
 */

export type SeatMark = 'right' | 'wrong';

export interface SeatView {
  seat: Seat;
  /** True when the short name is printed on the seat; otherwise it shows "?". */
  named: boolean;
  folded: boolean;
  hero: boolean;
  /** Highlighted, for example the seat that was just found. */
  lit: boolean;
  /** A short line under the name: "You", "Fold", "0.5 BB", "22%". */
  caption?: string;
  /** The same caption in words for a screen reader. */
  captionSpoken?: string;
  /** Place in the order of action, once it is shown. */
  order?: number;
  mark?: SeatMark;
}

export interface TableModelInput {
  table: LessonTable;
  format: TableFormat;
  /** True once the step is answered right: seats get their `namedOnRight` names. */
  answered: boolean;
  /** Whether the blinds and raise shares are printed on the seats. They are held back until the answer on a tap step. */
  showFigures: boolean;
  /** Raise share of each seat from the chart, as text. */
  shares?: ReadonlyMap<Seat, string>;
  lit?: readonly Seat[];
  /** The seats whose place in the order is shown, in order. */
  order?: readonly Seat[];
  marks?: ReadonlyMap<Seat, SeatMark>;
}

export const SMALL_BLIND_TEXT = '0.5 BB';
export const BIG_BLIND_TEXT = '1 BB';
export const POT_TEXT = 'Pot 1.5 BB';

/** `player` is the table size the player uses. */
export function resolveFormat(format: LessonFormat, player: TableFormat): TableFormat {
  return format === 'player' ? player : format;
}

function shows(table: LessonTable, what: 'dealer' | 'blinds' | 'shares' | 'legend'): boolean {
  return table.show?.includes(what) ?? false;
}

export const showsDealer = (table: LessonTable): boolean => shows(table, 'dealer');
export const showsLegend = (table: LessonTable): boolean => shows(table, 'legend');
export const showsShares = (table: LessonTable): boolean => shows(table, 'shares');
export const showsBlinds = (table: LessonTable): boolean => shows(table, 'blinds');

/** The seats that have folded: those not in `inHand`, or else those before the hero. */
export function foldedSeats(table: LessonTable, format: TableFormat): ReadonlySet<Seat> {
  const seats = seatsOf(format);
  if (table.inHand) return new Set(seats.filter((seat) => !table.inHand?.includes(seat)));
  const heroAt = table.hero ? seats.indexOf(table.hero) : -1;
  return new Set(heroAt > 0 ? seats.slice(0, heroAt) : []);
}

/** The seats whose short name is printed now. */
export function namedSeats(table: LessonTable, format: TableFormat, answered: boolean): ReadonlySet<Seat> {
  const before = table.named === undefined ? seatsOf(format) : seatsIn(table.named, format);
  const after = answered ? seatsIn(table.namedOnRight, format) : [];
  return new Set([...before, ...after]);
}

interface Caption {
  text: string;
  spoken: string;
}

function captionFor(seat: Seat, view: { hero: boolean; folded: boolean }, input: TableModelInput): Caption | undefined {
  if (view.hero) return { text: 'You', spoken: 'you' };
  if (view.folded) return { text: 'Fold', spoken: 'folded' };
  if (!input.showFigures) return undefined;
  if (showsShares(input.table)) {
    if (seat === 'BB') return { text: 'no chart', spoken: 'no chart' };
    const share = input.shares?.get(seat);
    return share === undefined ? undefined : { text: share, spoken: `raises ${share} of hands` };
  }
  if (showsBlinds(input.table)) {
    if (seat === 'SB') return { text: SMALL_BLIND_TEXT, spoken: 'half a big blind posted' };
    if (seat === 'BB') return { text: BIG_BLIND_TEXT, spoken: 'one big blind posted' };
  }
  return undefined;
}

/** One view per seat, in table order. */
export function buildSeatViews(input: TableModelInput): SeatView[] {
  const { table, format } = input;
  const named = namedSeats(table, format, input.answered);
  const folded = foldedSeats(table, format);
  return seatsOf(format).map((seat) => {
    const hero = table.hero === seat;
    const isFolded = folded.has(seat);
    const caption = captionFor(seat, { hero, folded: isFolded }, input);
    const place = input.order?.indexOf(seat) ?? -1;
    return {
      seat,
      named: named.has(seat),
      folded: isFolded,
      hero,
      lit: input.lit?.includes(seat) ?? false,
      caption: caption?.text,
      captionSpoken: caption?.spoken,
      order: place >= 0 ? place + 1 : undefined,
      mark: input.marks?.get(seat),
    };
  });
}

const MARK_WORDS: Record<SeatMark, string> = { right: 'right answer', wrong: 'your answer, wrong' };

/**
 * The name a screen reader announces for a seat. A named seat says its name and its full name;
 * an unnamed one says where it sits compared with the D marker. Neither says anything about the
 * answer: marks and order numbers appear only once the player has earned them.
 */
export function seatAriaLabel(view: SeatView, format: TableFormat): string {
  const base = view.named ? `${view.seat} (${spokenSeat(view.seat)})` : unnamedSeatName(view.seat, format);
  const parts = [base];
  if (view.captionSpoken) parts.push(view.captionSpoken);
  if (view.order !== undefined) parts.push(`acts number ${view.order}`);
  if (view.mark) parts.push(MARK_WORDS[view.mark]);
  return parts.join(', ');
}

/** The whole table in words, for a picture that has no buttons. */
export function tableSummary(views: readonly SeatView[], format: TableFormat, extra?: string): string {
  const seats = views.map((view) => seatAriaLabel(view, format)).join('. ');
  return `Table with ${views.length} seats. ${seats}.${extra ? ` ${extra}` : ''}`;
}

/** The pot printed on the felt, when the blinds are shown and may be revealed. */
export function potText(table: LessonTable, showFigures: boolean): string | undefined {
  return showsBlinds(table) && showFigures ? POT_TEXT : undefined;
}

const SUITS: readonly string[] = ['s', 'h', 'd', 'c'];

/** "Qs" as a card face. A string that is not a card gives null. */
export function parseCard(text: string): CardFace | null {
  if (text.length !== 2 || !SUITS.includes(text[1])) return null;
  return { rank: text[0], suit: text[1] as Suit };
}

/** The legend under a table: each named seat with its full name, in table order. */
export function legendSeats(views: readonly SeatView[]): Seat[] {
  return views.filter((view) => view.named).map((view) => view.seat);
}
