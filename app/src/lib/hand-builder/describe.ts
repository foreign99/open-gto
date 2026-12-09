import type { Hand, HandAction } from '@schema/hand.types';
import { computeResults, formatHundredths, liveSeats, positionsFor, potTotal, replayHand, type HandState } from '../hands';
import { cardsLabel } from './cards';
import { longName } from './layout';

/** Position name of every seat in a hand, or an empty map when the seats are not a valid table. */
export function namesOf(hand: Pick<Hand, 'seats' | 'button'>): Record<number, string> {
  return positionsFor(hand.seats.map((seat) => seat.seat), hand.button) ?? {};
}

const lower = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

export interface Namer {
  /** "Big blind". */
  long: (seat: number) => string;
  /** "BB". */
  short: (seat: number) => string;
}

export function namerFor(names: Readonly<Record<number, string>>): Namer {
  return { long: (seat) => longName(names[seat] ?? `Seat ${seat}`), short: (seat) => names[seat] ?? `Seat ${seat}` };
}

/** What one action did, in words. `before` is the state the action was taken in. */
export function actionLine(before: HandState, action: HandAction, namer: Namer, short = false): string {
  const who = short ? namer.short(action.seat) : namer.long(action.seat);
  const allIn = action.allIn ? ', all-in' : '';
  const toCall = Math.max(0, before.currentBet - before.bets[action.seat]);
  switch (action.act) {
    case 'fold':
      return `${who} folds`;
    case 'check':
      return `${who} checks`;
    case 'call':
      return `${who} calls ${formatHundredths(Math.min(toCall, before.stacks[action.seat]))}${allIn}`;
    case 'bet':
    case 'raise': {
      const to = Math.round((action.to ?? 0) * 100);
      if (action.act === 'raise') return `${who} raises to ${formatHundredths(to)}${allIn}`;
      const pot = potTotal(before);
      const added = to - before.bets[action.seat];
      const share = pot > 0 && !short ? ` (${Math.round((added / pot) * 100)}% of the pot)` : '';
      return short ? `${who} bets ${formatHundredths(to)}${allIn}` : `${who} bets ${formatHundredths(added)} into ${formatHundredths(pot)}${share}${allIn}`;
    }
  }
}

export interface HandSummary {
  id: string;
  /** The title the player gave, or one made from the cards and seats. */
  title: string;
  hasOwnTitle: boolean;
  playedOn: string;
  status: Hand['status'];
  kind: Hand['kind'];
  heroSeat: number | null;
  heroPosition: string | null;
  /** "Button against big blind". */
  seatLine: string;
  heroCards: readonly string[];
  board: readonly string[];
  /** The hero's result in hundredths of a big blind, or null when there is none. */
  net: number | null;
  resultText: string;
  tags: readonly string[];
}

/** Money as plain text with a unit: "11.1 BB". */
export const bb = (hundredths: number): string => `${formatHundredths(hundredths)} BB`;

export function resultText(hand: Hand, net: number | null): string {
  if (hand.status === 'ends-early') return 'Ends early';
  if (net === null) return 'Not finished';
  if (net > 0) return `Won ${bb(net)}`;
  if (net < 0) return `Lost ${bb(-net)}`;
  return 'Broke even';
}

function seatLineOf(hand: Hand, names: Record<number, string>, hero: number | null): string {
  if (hero === null) return '';
  const heroName = longName(names[hero] ?? `Seat ${hero}`);
  const replay = replayHand(hand);
  const atFlop = replay.states.find((state) => state.board.length >= 3);
  const reference = atFlop ?? replay.states[replay.states.length - 1];
  if (!reference) return heroName;
  const live = liveSeats(reference);
  if (!live.includes(hero)) return heroName;
  const others = live.filter((seat) => seat !== hero);
  if (others.length === 1) return `${heroName} against ${lower(longName(names[others[0]] ?? `Seat ${others[0]}`))}`;
  if (others.length > 1) return `${heroName} against ${others.length} players`;
  return heroName;
}

/** Everything a list row or a title needs, worked out from the hand. */
export function summarise(hand: Hand): HandSummary {
  const names = namesOf(hand);
  const heroSeat = hand.seats.find((seat) => seat.hero) ?? null;
  const hero = heroSeat?.seat ?? null;
  const heroCards = heroSeat?.cards ?? [];
  const seatLine = seatLineOf(hand, names, hero);
  const results = computeResults(hand);
  const net = hero !== null && results?.resolved ? (results.players.find((player) => player.seat === hero)?.net ?? null) : null;
  const made = heroCards.length ? `${cardsLabel(heroCards)}, ${lower(seatLine)}` : lower(seatLine) || 'Hand';
  return {
    id: hand.id,
    title: hand.title || made,
    hasOwnTitle: hand.title !== '',
    playedOn: hand.playedOn,
    status: hand.status,
    kind: hand.kind,
    heroSeat: hero,
    heroPosition: hero === null ? null : (names[hero] ?? null),
    seatLine,
    heroCards,
    board: hand.streets.flatMap((street) => street.cards ?? []),
    net,
    resultText: resultText(hand, net),
    tags: hand.tags,
  };
}

/** The made-up title for a hand in entry, shown as the placeholder in the title field. */
export function madeTitle(hand: Hand): string {
  return summarise({ ...hand, title: '' }).title;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "9 Dec 2026" for "2026-12-09". Anything else comes back as it is. */
export function dateLabel(text: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) return text;
  return `${Number(match[3])} ${MONTHS[Number(match[2]) - 1] ?? match[2]} ${match[1]}`;
}
