import { getSeatsForFormat, type Seat, type TableFormat } from '@schema/preflop.types';
import type { SeatAnswer, SeatSelection, Street } from '@schema/lesson.types';
import { getSeatInfo } from './preflop';

/**
 * The rules of seating, as lessons teach them. Every answer a seat question has comes from
 * here, so a lesson file never types a result and the table model is the one source of truth.
 *
 * A table lists its seats in order of action before the flop: the seat after the big blind
 * first, the big blind last. The seat after the button is the small blind.
 */

/** The seats of a table in order of action before the flop. */
export function seatsOf(format: TableFormat): readonly Seat[] {
  return getSeatsForFormat(format);
}

/**
 * The order the seats act in on one street. Before the flop it is the table order. After the
 * flop the small blind acts first and the button last. A seat that has folded is skipped, so
 * `inHand` (when given) lists the seats that remain.
 */
export function actionOrder(format: TableFormat, street: Street, inHand?: readonly Seat[]): Seat[] {
  const seats = seatsOf(format);
  const start = street === 'postflop' ? seats.indexOf('SB') : 0;
  const order = [...seats.slice(start), ...seats.slice(0, start)];
  return inHand ? order.filter((seat) => inHand.includes(seat)) : order;
}

export function firstToAct(format: TableFormat, street: Street, inHand?: readonly Seat[]): Seat {
  return actionOrder(format, street, inHand)[0];
}

export function lastToAct(format: TableFormat, street: Street, inHand?: readonly Seat[]): Seat {
  const order = actionOrder(format, street, inHand);
  return order[order.length - 1];
}

/** Where the button goes after the hand: one seat to the left, which is the small blind. */
export function nextButton(format: TableFormat): Seat {
  const seats = seatsOf(format);
  return seats[(seats.indexOf('BTN') + 1) % seats.length];
}

/** The part of a lesson table that decides who is in the hand. */
interface InHandTable {
  inHand?: readonly Seat[];
}

/** The seat a tap question is looking for. A named seat is used as written; a rule is computed. */
export function rightSeat(answer: SeatAnswer, format: TableFormat, table?: InHandTable): Seat {
  if ('seat' in answer) return answer.seat;
  if (answer.rule === 'nextButton') return nextButton(format);
  const pick = answer.rule === 'firstToAct' ? firstToAct : lastToAct;
  return pick(format, answer.street, table?.inHand);
}

/** The seat's name inside a sentence: "under the gun", "cutoff", "big blind". */
export function spokenSeat(seat: Seat): string {
  return getSeatInfo(seat, '9max').name;
}

/** "Under the gun", "Cutoff", "Big blind". */
export function seatFullName(seat: Seat): string {
  const name = spokenSeat(seat);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** "Order: under the gun, hijack, cutoff, button, small blind, big blind". */
export function orderSentence(order: readonly Seat[]): string {
  return `Order: ${order.map(spokenSeat).join(', ')}`;
}

/**
 * What a screen reader says for a seat that is not named yet: where it sits compared with the
 * D marker, counting to the left (the way the players act). It says nothing a sighted player
 * could not see from the marker.
 */
export function unnamedSeatName(seat: Seat, format: TableFormat): string {
  const seats = seatsOf(format);
  const buttonAt = seats.indexOf('BTN');
  const places = (seats.indexOf(seat) - buttonAt + seats.length) % seats.length;
  if (places === 0) return 'Seat with the D marker';
  return `Seat ${places} ${places === 1 ? 'place' : 'places'} to the left of the D marker`;
}

/** The seats a `named` or `namedOnRight` value stands for at this table size. */
export function seatsIn(selection: SeatSelection | undefined, format: TableFormat): readonly Seat[] {
  if (selection === undefined) return [];
  return selection === 'all' ? seatsOf(format) : selection;
}
