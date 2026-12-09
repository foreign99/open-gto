import type { HoleCards, PotWinners } from '@schema/hand.types';
import { evaluateText } from '../cards';
import { liveSeats, type HandState } from './engine';
import type { Hundredths } from './money';
import { clockwiseFrom } from './positions';

export interface Pot {
  amount: Hundredths;
  /** Seats still in the hand that can win this pot. */
  eligible: number[];
}

export interface PotOutcome extends Pot {
  /** Winners worked out from the cards (or the only eligible seat), or null when unknown. */
  derived: number[] | null;
  /** Winners stored in the record for this pot, or null. */
  stored: number[] | null;
  /** `derived` when known, else `stored`, else null. */
  winners: number[] | null;
}

export interface PlayerResult {
  seat: number;
  invested: Hundredths;
  won: Hundredths;
  /** `won` minus `invested`, including any dead money (folded players' chips) won. */
  net: Hundredths;
}

export interface Settlement {
  pots: PotOutcome[];
  players: PlayerResult[];
  /** True when every pot has winners, so `players` is final. */
  resolved: boolean;
}

/**
 * The main pot and side pots, built from what each seat put in over the whole hand, less its
 * dead money (the big blind ante). A level is each distinct amount a seat still in the hand
 * put in; the chips up to that level from every seat (folded seats too, that is the dead
 * money of folded players) form one pot that only seats which reached the level can win.
 * The big blind ante goes into the main pot whole, so a short big blind cannot win its own
 * ante back in a side pot. Chips above the highest level of a seat in the hand go to the last
 * pot. Uncalled bets were already returned by the engine.
 */
export function buildPots(state: HandState): Pot[] {
  const live = liveSeats(state);
  const counted = (seat: number): Hundredths => state.invested[seat] - state.dead[seat];
  const levels = [...new Set(live.map(counted).filter((amount) => amount > 0))].sort((a, b) => a - b);
  const pots: Pot[] = [];
  let previous = 0;
  for (const level of levels) {
    const amount = state.seats.reduce((sum, seat) => sum + Math.min(counted(seat), level) - Math.min(counted(seat), previous), 0);
    pots.push({ amount, eligible: live.filter((seat) => counted(seat) >= level) });
    previous = level;
  }
  const total = state.seats.reduce((sum, seat) => sum + state.invested[seat], 0);
  if (pots.length === 0) return total > 0 ? [{ amount: total, eligible: live }] : [];
  pots[0].amount += state.seats.reduce((sum, seat) => sum + state.dead[seat], 0);
  const assigned = pots.reduce((sum, pot) => sum + pot.amount, 0);
  pots[pots.length - 1].amount += total - assigned;
  return pots;
}

function bestSeats(seats: readonly number[], known: Readonly<Record<number, HoleCards>>, board: readonly string[]): number[] | null {
  const scored: { seat: number; score: number }[] = [];
  for (const seat of seats) {
    const hole = known[seat];
    const score = hole ? evaluateText([...hole, ...board]) : null;
    if (score === null) return null;
    scored.push({ seat, score });
  }
  const top = Math.max(...scored.map((s) => s.score));
  return scored.filter((s) => s.score === top).map((s) => s.seat);
}

/** A mucked hand is dead: it cannot win a pot it is eligible for, unless nobody else is. */
function derivedWinners(pot: Pot, state: HandState, known: Readonly<Record<number, HoleCards>>, mucked: readonly number[]): number[] | null {
  if (pot.eligible.length === 1) return [...pot.eligible];
  const contenders = pot.eligible.filter((seat) => !mucked.includes(seat));
  if (contenders.length === 1) return contenders;
  if (contenders.length === 0 || state.board.length < 5) return null;
  return bestSeats(contenders, known, state.board);
}

/** Splits `amount` among `winners`; odd hundredths go one each to the winners nearest after the button. */
function split(amount: Hundredths, winners: readonly number[], state: HandState): Map<number, Hundredths> {
  const order = clockwiseFrom(state.seats, state.button);
  const sorted = [...winners].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const share = Math.floor(amount / sorted.length);
  const extra = amount - share * sorted.length;
  return new Map(sorted.map((seat, i) => [seat, share + (i < extra ? 1 : 0)]));
}

/**
 * Awards the pots and works out each player's result. `known` holds every seat's known hole
 * cards, including shown cards. `stored` holds the record's stored winners. `mucked` lists the
 * seats that mucked at the showdown, which cannot win a contested pot. Returns null while
 * the hand has not reached the end of betting: an uncontested win, a showdown, or an
 * all-in run-out (where the board may be left incomplete).
 */
export function settle(
  state: HandState,
  known: Readonly<Record<number, HoleCards>>,
  stored: readonly PotWinners[],
  mucked: readonly number[] = [],
): Settlement | null {
  const finished = state.phase === 'ended' || state.phase === 'showdown' || (state.phase === 'board' && state.runout);
  if (!finished) return null;
  const pots: PotOutcome[] = buildPots(state).map((pot, index) => {
    const derived = derivedWinners(pot, state, known, mucked);
    const entry = stored.find((winners) => winners.pot === index);
    const storedSeats = entry && entry.seats.every((seat) => pot.eligible.includes(seat)) ? [...entry.seats] : null;
    return { ...pot, derived, stored: storedSeats, winners: derived ?? storedSeats };
  });
  const won = new Map<number, Hundredths>(state.seats.map((seat) => [seat, 0]));
  for (const pot of pots) {
    if (!pot.winners || pot.winners.length === 0) continue;
    for (const [seat, share] of split(pot.amount, pot.winners, state)) won.set(seat, (won.get(seat) ?? 0) + share);
  }
  const players = state.seats.map((seat) => {
    const paidOut = won.get(seat) ?? 0;
    return { seat, invested: state.invested[seat], won: paidOut, net: paidOut - state.invested[seat] };
  });
  return { pots, players, resolved: pots.every((pot) => pot.winners !== null && pot.winners.length > 0) };
}
