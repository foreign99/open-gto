import type { Hand, HandAction } from '@schema/hand.types';
import { computeResults, displayUnitOf, formatAmount, liveSeats, positionsFor, potTotal, replayHand, type DisplayUnit, type HandState } from '../hands';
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
export function actionLine(before: HandState, action: HandAction, namer: Namer, short = false, unit: DisplayUnit = 'bb'): string {
  const who = short ? namer.short(action.seat) : namer.long(action.seat);
  const allIn = action.allIn ? ', all-in' : '';
  const toCall = Math.max(0, before.currentBet - before.bets[action.seat]);
  const fmt = (hundredths: number) => formatAmount(hundredths, unit, 'short');
  switch (action.act) {
    case 'fold':
      return `${who} folds`;
    case 'check':
      return `${who} checks`;
    case 'call':
      return `${who} calls ${fmt(Math.min(toCall, before.stacks[action.seat]))}${allIn}`;
    case 'bet':
    case 'raise': {
      const to = Math.round((action.to ?? 0) * 100);
      if (action.act === 'raise') return `${who} raises to ${fmt(to)}${allIn}`;
      const pot = potTotal(before);
      const added = to - before.bets[action.seat];
      const share = pot > 0 && !short ? ` (${Math.round((added / pot) * 100)}% of the pot)` : '';
      return short ? `${who} bets ${fmt(to)}${allIn}` : `${who} bets ${fmt(added)} into ${fmt(pot)}${share}${allIn}`;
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
  /** How much preflop raising there was: "Unopened", "Limped", "Single raised", "Three-bet" or "Four-bet or more". */
  pot: PotKind;
  /** The furthest street the hand reached. */
  reached: ReachedKind;
  /** Players who saw the flop, or null when there was no flop. */
  flopPlayers: 'Two' | 'Three or more' | null;
  /** The title made from the seats and the pot: "Button against big blind · single raised pot". */
  autoTitle: string;
  heroCards: readonly string[];
  board: readonly string[];
  /** The hero's result in hundredths of a big blind, or null when there is none. */
  net: number | null;
  resultText: string;
  tags: readonly string[];
}

/** Money as plain text with a unit: "11.1 BB", "$45", or "1,500 chips". */
export const moneyText = (hundredths: number, unit: DisplayUnit = 'bb'): string => formatAmount(hundredths, unit, 'unit');

/** Money as plain text in big blinds: "11.1 BB". */
export const bb = (hundredths: number): string => moneyText(hundredths, 'bb');

export function resultText(hand: Hand, net: number | null): string {
  if (hand.status === 'ends-early') return 'Ends early';
  if (net === null) return 'Not finished';
  const unit = displayUnitOf(hand.game);
  if (net > 0) return `Won ${moneyText(net, unit)}`;
  if (net < 0) return `Lost ${moneyText(-net, unit)}`;
  return 'Broke even';
}

/** "Unopened": nobody raised or limped, such as a walk or a hand stopped before the first call. */
export type PotKind = 'Unopened' | 'Limped' | 'Single raised' | 'Three-bet' | 'Four-bet or more';
export type ReachedKind = 'Preflop' | 'Flop' | 'Turn' | 'River' | 'Showdown';

function preflopRaises(hand: Hand): number {
  return (hand.streets.find((street) => street.street === 'preflop')?.actions ?? []).filter((action) => action.act === 'raise').length;
}

function potKindOf(hand: Hand): PotKind {
  const raises = preflopRaises(hand);
  if (raises === 0) return (hand.streets.find((street) => street.street === 'preflop')?.actions ?? []).some((action) => action.act === 'call') ? 'Limped' : 'Unopened';
  return raises === 1 ? 'Single raised' : raises === 2 ? 'Three-bet' : 'Four-bet or more';
}

/** The pot in a title: "single raised pot", "five-bet pot". Empty for an unopened pot. */
function potWords(pot: PotKind, raises: number): string {
  if (pot === 'Unopened') return '';
  if (pot !== 'Four-bet or more') return `${lower(pot)} pot`;
  return raises === 3 ? 'four-bet pot' : raises === 4 ? 'five-bet pot' : 'six-bet or bigger pot';
}

function reachedOf(hand: Hand, replay: ReturnType<typeof replayHand>): ReachedKind {
  const end = replay.states[replay.states.length - 1];
  if (end && end.phase === 'showdown' && liveSeats(end).length > 1) return 'Showdown';
  const streets = hand.streets.map((street) => street.street);
  const last = streets[streets.length - 1] ?? 'preflop';
  return last === 'preflop' ? 'Preflop' : last === 'flop' ? 'Flop' : last === 'turn' ? 'Turn' : 'River';
}

function seatLineOf(replay: ReturnType<typeof replayHand>, names: Record<number, string>, hero: number | null): string {
  if (hero === null) return '';
  const heroName = longName(names[hero] ?? `Seat ${hero}`);
  const atFlop = replay.states.find((state) => state.board.length >= 3);
  const reference = atFlop ?? replay.states[replay.states.length - 1];
  if (!reference) return heroName;
  const live = liveSeats(reference);
  if (!live.includes(hero)) return heroName;
  const others = live.filter((seat) => seat !== hero);
  if (others.length === 1) return `${heroName} against ${lower(longName(names[others[0]] ?? `Seat ${others[0]}`))}`;
  if (others.length > 1) return `${heroName} in a multiway pot`;
  return heroName;
}

/** Everything a list row or a title needs, worked out from the hand. */
export function summarise(hand: Hand): HandSummary {
  const names = namesOf(hand);
  const heroSeat = hand.seats.find((seat) => seat.hero) ?? null;
  const hero = heroSeat?.seat ?? null;
  const heroCards = heroSeat?.cards ?? [];
  const replay = replayHand(hand);
  const seatLine = seatLineOf(replay, names, hero);
  const pot = potKindOf(hand);
  const flop = replay.states.find((state) => state.board.length >= 3);
  const flopCount = flop ? liveSeats(flop).length : 0;
  const autoTitle = [seatLine, potWords(pot, preflopRaises(hand))].filter(Boolean).join(' · ');
  const results = computeResults(hand);
  const net = hero !== null && results?.resolved ? (results.players.find((player) => player.seat === hero)?.net ?? null) : null;
  return {
    id: hand.id,
    title: hand.title || autoTitle || 'Hand',
    hasOwnTitle: hand.title !== '',
    playedOn: hand.playedOn,
    status: hand.status,
    kind: hand.kind,
    heroSeat: hero,
    heroPosition: hero === null ? null : (names[hero] ?? null),
    seatLine,
    pot,
    reached: reachedOf(hand, replay),
    flopPlayers: flopCount === 0 ? null : flopCount === 2 ? 'Two' : 'Three or more',
    autoTitle: autoTitle || 'Hand',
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
