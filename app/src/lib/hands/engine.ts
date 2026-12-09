import { HAND_LIMITS, type ActionKind, type HandAction, type HandSetup, type HoleCards, type Street } from '@schema/hand.types';
import { isCardText } from '../cards';
import { isRecordAmount, toHundredths, type Hundredths } from './money';
import { MAX_PLAYERS, MIN_PLAYERS, clockwiseFrom } from './positions';

/**
 * The hand engine: pure functions over an immutable `HandState`. No DOM, no storage.
 * All money is in whole hundredths of the hand's unit (see `money.ts`). Every function that
 * can fail returns `{ ok: false, reason }` with a plain sentence; none of them throws on
 * bad input.
 */

export type Phase =
  /** A seat is to act (`toAct`). */
  | 'betting'
  /** The betting round is closed; the next street's cards are due (`cardsDue`). */
  | 'board'
  /** Betting is over on the river, or the board is complete in an all-in run-out. */
  | 'showdown'
  /** Everyone but one folded. */
  | 'ended';

export interface HandState {
  /** Seats dealt in, ascending. */
  readonly seats: readonly number[];
  readonly button: number;
  readonly bigBlind: Hundredths;
  /** The street being played, or the street whose betting just closed while `phase` is 'board'. */
  readonly street: Street;
  readonly phase: Phase;
  readonly board: readonly string[];
  /** Chips behind, per seat. */
  readonly stacks: Readonly<Record<number, Hundredths>>;
  /** Chips in front of each seat on this street. */
  readonly bets: Readonly<Record<number, Hundredths>>;
  /** Chips each seat has put in over the whole hand, antes and current bets included. */
  readonly invested: Readonly<Record<number, Hundredths>>;
  /**
   * The part of `invested` that is dead money: the big blind ante. It goes into the main pot
   * and does not count towards the seat's level in the side pots (see `buildPots`).
   */
  readonly dead: Readonly<Record<number, Hundredths>>;
  readonly folded: readonly number[];
  readonly allIn: readonly number[];
  /** Seats still to act on this street, in order. */
  readonly pending: readonly number[];
  readonly toAct: number | null;
  /** The highest bet on this street. */
  readonly currentBet: Hundredths;
  /** The size of the last full bet or raise; the next raise must add at least this much. */
  readonly raiseIncrement: Hundredths;
  /**
   * Seats allowed to raise. A seat that has acted on this street may raise again only when it
   * faces at least a full raise over the bet it last matched, from one raise or from several
   * short all-ins together (TDA rule 49-A).
   */
  readonly canRaise: readonly number[];
  /** The highest bet on this street when each seat last acted. Seats that have not acted are absent. */
  readonly matched: Readonly<Record<number, Hundredths>>;
  /** True when fewer than two seats can still bet, so the rest of the board is just dealt. */
  readonly runout: boolean;
  /** Hole cards known from the setup. */
  readonly holeCards: Readonly<Record<number, HoleCards>>;
}

export interface Failure {
  ok: false;
  reason: string;
}

export type Applied = { ok: true; state: HandState } | Failure;

/** What the seat to act may do. */
export interface LegalActions {
  seat: number;
  /** In display order: fold (only when facing a bet), check or call, then bet or raise. */
  actions: readonly ActionKind[];
  stack: Hundredths;
  /** Chips this seat already has in on this street. */
  bet: Hundredths;
  /** What it would take to match the highest bet. May be more than the stack. */
  toCall: Hundredths;
  /** What a call costs: `toCall`, capped at the stack. */
  callAmount: Hundredths;
  callIsAllIn: boolean;
  /** The bet or raise range as "to" amounts (total on this street), or null when none is allowed. */
  aggressive: { kind: 'bet' | 'raise'; minTo: Hundredths; maxTo: Hundredths } | null;
}

type CollectionKey = 'seats' | 'board' | 'folded' | 'allIn' | 'pending' | 'canRaise' | 'matched' | 'stacks' | 'bets' | 'invested' | 'dead' | 'holeCards';

/** A HandState being built inside one transition. Never leaves this file. */
type Draft = { -readonly [K in Exclude<keyof HandState, CollectionKey>]: HandState[K] } & {
  seats: number[];
  board: string[];
  folded: number[];
  allIn: number[];
  pending: number[];
  canRaise: number[];
  matched: Record<number, Hundredths>;
  stacks: Record<number, Hundredths>;
  bets: Record<number, Hundredths>;
  invested: Record<number, Hundredths>;
  dead: Record<number, Hundredths>;
  holeCards: Record<number, HoleCards>;
};

const NEXT_STREET: Readonly<Record<Street, Street | null>> = {
  preflop: 'flop',
  flop: 'turn',
  turn: 'river',
  river: null,
};
const CARDS_PER_STREET: Readonly<Record<Street, number>> = { preflop: 0, flop: 3, turn: 1, river: 1 };

export const fail = (reason: string): Failure => ({ ok: false, reason });

function draftOf(state: HandState): Draft {
  return {
    ...state,
    seats: [...state.seats],
    board: [...state.board],
    stacks: { ...state.stacks },
    bets: { ...state.bets },
    invested: { ...state.invested },
    dead: { ...state.dead },
    folded: [...state.folded],
    allIn: [...state.allIn],
    pending: [...state.pending],
    canRaise: [...state.canRaise],
    matched: { ...state.matched },
    holeCards: { ...state.holeCards },
  };
}

/** Seats still in the hand. */
export function liveSeats(state: HandState): number[] {
  return state.seats.filter((seat) => !state.folded.includes(seat));
}

/** Seats that can still act: in the hand and not all-in. */
export function activeSeats(state: HandState): number[] {
  return liveSeats(state).filter((seat) => !state.allIn.includes(seat));
}

/** Everything in the middle, bets in front of players included. */
export function potTotal(state: HandState): Hundredths {
  return state.seats.reduce((sum, seat) => sum + state.invested[seat], 0);
}

/** The street whose cards are due, and how many, or null when no cards are due. */
export function cardsDue(state: HandState): { street: Street; count: number } | null {
  const street = state.phase === 'board' ? NEXT_STREET[state.street] : null;
  return street ? { street, count: CARDS_PER_STREET[street] } : null;
}

// ---------------------------------------------------------------- setup

function checkSetup(setup: HandSetup): string | null {
  const { game, seats, button } = setup;
  const amounts = [...seats.map((s) => s.stack), game.smallBlind, game.bigBlind, game.ante.amount, game.straddle?.amount ?? 0];
  if (!amounts.every((value) => isRecordAmount(value, HAND_LIMITS.maxAmount))) return 'An amount is not zero or more with at most two decimals';
  const numbers = seats.map((s) => s.seat);
  if (numbers.length < MIN_PLAYERS || numbers.length > MAX_PLAYERS) return 'A hand needs two to nine players';
  if (new Set(numbers).size !== numbers.length) return 'Two players share a seat';
  if (numbers.some((n) => !Number.isInteger(n) || n < 1 || n > game.tableSize)) return 'A seat number is outside the table';
  if (!numbers.includes(button)) return 'The button is not on a seat that is dealt in';
  if (seats.some((s) => toHundredths(s.stack) <= 0)) return 'Every player needs a stack';
  const { smallBlind, bigBlind, straddle } = game;
  if (toHundredths(bigBlind) <= 0 || toHundredths(smallBlind) <= 0) return 'The blinds must be more than zero';
  if (toHundredths(smallBlind) > toHundredths(bigBlind)) return 'The small blind is more than the big blind';
  if (straddle && numbers.length < 3) return 'A straddle needs at least three players';
  if (straddle && toHundredths(straddle.amount) <= toHundredths(bigBlind)) return 'The straddle must be more than the big blind';
  return null;
}

function post(draft: Draft, seat: number, amount: Hundredths, inFront: boolean): Hundredths {
  const paid = Math.min(amount, draft.stacks[seat]);
  draft.stacks[seat] -= paid;
  draft.invested[seat] += paid;
  if (inFront) draft.bets[seat] += paid;
  if (draft.stacks[seat] === 0 && !draft.allIn.includes(seat)) draft.allIn.push(seat);
  return paid;
}

/**
 * The big blind ante is posted after the blind, so a big blind who cannot cover both pays the
 * blind in full first and the ante with what is left. It is dead money in the main pot. Both
 * follow the recommendation of the H1 and H2 review, which the owner accepted. They are a
 * convention choice: the review reports that the TDA moved to blind first in 2024 (RP-11) but
 * could not read that text, and found no written rule for the pot, so neither is a verified
 * citation.
 */
function postBigBlindAnte(draft: Draft, seat: number, amount: Hundredths): void {
  draft.dead[seat] += post(draft, seat, amount, false);
}

function postBlindsAndAntes(draft: Draft, setup: HandSetup): number {
  const { ante, smallBlind, bigBlind, straddle } = setup.game;
  const order = clockwiseFrom(draft.seats, setup.button);
  const headsUp = draft.seats.length === MIN_PLAYERS;
  const smallSeat = headsUp ? setup.button : order[0];
  const bigSeat = headsUp ? order[0] : order[1];
  if (ante.type === 'every') draft.seats.forEach((seat) => post(draft, seat, toHundredths(ante.amount), false));
  post(draft, smallSeat, toHundredths(smallBlind), true);
  post(draft, bigSeat, toHundredths(bigBlind), true);
  if (ante.type === 'bb') postBigBlindAnte(draft, bigSeat, toHundredths(ante.amount));
  if (!straddle) return bigSeat;
  const straddleSeat = clockwiseFrom(draft.seats, bigSeat)[0];
  post(draft, straddleSeat, toHundredths(straddle.amount), true);
  return straddleSeat;
}

/**
 * Deals a hand: posts the antes, blinds and straddle, and finds the first seat to act.
 * Before the flop the order starts after the last poster and ends with that poster (the big
 * blind or the straddler), who has the option. Heads-up, the button posts the small blind
 * and acts first.
 *
 * Straddle and the minimum raise: the straddle plays as a bigger big blind, so before the
 * flop a raise must add at least the straddle (to 4 over a straddle of 2). Robert's Rules of
 * Poker, no-limit rule 2: "A straddle bet sets a new minimum bring-in, and is not treated as
 * a raise." After the flop the minimum bet is the big blind again.
 */
export function createHand(setup: HandSetup): Applied {
  const problem = checkSetup(setup);
  if (problem) return fail(problem);
  const seats = setup.seats.map((s) => s.seat).sort((a, b) => a - b);
  const zero = Object.fromEntries(seats.map((seat) => [seat, 0]));
  const bigBlind = toHundredths(setup.game.bigBlind);
  const draft: Draft = {
    seats,
    button: setup.button,
    bigBlind,
    street: 'preflop',
    phase: 'betting',
    board: [],
    stacks: Object.fromEntries(setup.seats.map((s) => [s.seat, toHundredths(s.stack)])),
    bets: { ...zero },
    invested: { ...zero },
    dead: { ...zero },
    folded: [],
    allIn: [],
    pending: [],
    toAct: null,
    currentBet: 0,
    raiseIncrement: bigBlind,
    canRaise: [],
    matched: {},
    runout: false,
    holeCards: Object.fromEntries(setup.seats.filter((s) => s.cards).map((s) => [s.seat, s.cards as HoleCards])),
  };
  const lastPoster = postBlindsAndAntes(draft, setup);
  // A big blind all-in for less than the blind still sets the bet at the full big blind: the
  // others call and raise from it (owner ruling on the H1 and H2 review). Any excess over the
  // short blind is a side pot, or is returned when it is uncalled.
  draft.currentBet = Math.max(bigBlind, ...seats.map((seat) => draft.bets[seat]));
  draft.raiseIncrement = setup.game.straddle ? Math.max(bigBlind, draft.bets[lastPoster]) : bigBlind;
  draft.canRaise = activeSeats(draft);
  draft.pending = clockwiseFrom(seats, lastPoster).filter((seat) => !draft.allIn.includes(seat));
  advance(draft);
  return { ok: true, state: seal(draft) };
}

// ---------------------------------------------------------------- legal actions

function opponentsToAct(state: HandState, seat: number): number {
  return activeSeats(state).filter((other) => other !== seat).length;
}

function aggressiveRange(state: HandState, seat: number, toCall: Hundredths): LegalActions['aggressive'] {
  const stack = state.stacks[seat];
  const allowed = state.canRaise.includes(seat) && stack > toCall && opponentsToAct(state, seat) > 0;
  if (!allowed) return null;
  const maxTo = state.bets[seat] + stack;
  const minTo = Math.min(state.currentBet + state.raiseIncrement, maxTo);
  return { kind: state.currentBet === 0 ? 'bet' : 'raise', minTo, maxTo };
}

/** The choices for the seat to act, or null when no seat is to act. Never empty while a seat is to act. */
export function legalActions(state: HandState): LegalActions | null {
  const seat = state.toAct;
  if (state.phase !== 'betting' || seat === null) return null;
  const toCall = Math.max(0, state.currentBet - state.bets[seat]);
  const stack = state.stacks[seat];
  const aggressive = aggressiveRange(state, seat, toCall);
  const actions: ActionKind[] = [];
  if (toCall > 0) actions.push('fold', 'call');
  else actions.push('check');
  if (aggressive) actions.push(aggressive.kind);
  return {
    seat,
    actions,
    stack,
    bet: state.bets[seat],
    toCall,
    callAmount: Math.min(toCall, stack),
    callIsAllIn: toCall > 0 && toCall >= stack,
    aggressive,
  };
}

// ---------------------------------------------------------------- applying an action

function refundUncalled(draft: Draft): void {
  const ranked = [...draft.seats].sort((a, b) => draft.bets[b] - draft.bets[a]);
  const [top, second] = ranked;
  const excess = draft.bets[top] - draft.bets[second];
  if (excess <= 0) return;
  draft.bets[top] -= excess;
  draft.invested[top] -= excess;
  draft.stacks[top] += excess;
  draft.allIn = draft.allIn.filter((seat) => seat !== top);
}

function clearStreet(draft: Draft): void {
  draft.seats.forEach((seat) => {
    draft.bets[seat] = 0;
  });
  draft.currentBet = 0;
  draft.pending = [];
  draft.canRaise = [];
  draft.matched = {};
}

function endUncontested(draft: Draft): void {
  refundUncalled(draft);
  clearStreet(draft);
  draft.phase = 'ended';
}

function closeStreet(draft: Draft): void {
  refundUncalled(draft);
  clearStreet(draft);
  draft.runout = activeSeats(draft).length < 2;
  draft.phase = draft.street === 'river' ? 'showdown' : 'board';
}

/** Drops seats that have nothing to decide, then closes the street or the hand when it is over. */
function advance(draft: Draft): void {
  if (liveSeats(draft).length === 1) return endUncontested(draft);
  const active = activeSeats(draft);
  const loneActive = active.length === 1 && draft.bets[active[0]] >= draft.currentBet;
  if (active.length === 0 || loneActive) draft.pending = [];
  if (draft.pending.length === 0) closeStreet(draft);
}

function seal(draft: Draft): HandState {
  draft.toAct = draft.phase === 'betting' ? (draft.pending[0] ?? null) : null;
  return draft;
}

const sentence = (seat: number, what: string, street: Street): string => `Seat ${seat} ${what}, ${street}`;

function wrongPhase(state: HandState, seat: number): Failure {
  const due = cardsDue(state);
  if (due) return fail(`Seat ${seat} acts before the ${due.street} is dealt, ${state.street}`);
  return fail(sentence(seat, 'acts after the hand is over', state.street));
}

function removeFromFront(draft: Draft, seat: number): void {
  draft.pending.shift();
  draft.canRaise = draft.canRaise.filter((s) => s !== seat);
}

function applyCall(draft: Draft, legal: LegalActions, action: HandAction): Failure | null {
  if (legal.toCall === 0) return fail(sentence(legal.seat, 'calls with nothing to call', draft.street));
  if (action.allIn && !legal.callIsAllIn) return fail(sentence(legal.seat, 'is marked all-in but has chips left', draft.street));
  post(draft, legal.seat, legal.callAmount, true);
  return null;
}

/** True when `seat` has not acted on this street, or the bet has gone up by a full raise since it last did. */
function facesFullRaise(draft: Draft, seat: number): boolean {
  const last = draft.matched[seat];
  return last === undefined || draft.currentBet - last >= draft.raiseIncrement;
}

function applyAggressive(draft: Draft, legal: LegalActions, action: HandAction): Failure | null {
  const { seat } = legal;
  const wanted = action.act === 'bet' ? 'bets' : 'raises';
  const range = legal.aggressive;
  if (!range) return fail(sentence(seat, `cannot ${action.act} here`, draft.street));
  if (range.kind !== action.act) return fail(sentence(seat, `${wanted} but must ${range.kind}`, draft.street));
  if (typeof action.to !== 'number' || !Number.isFinite(action.to)) return fail(sentence(seat, `${wanted} without an amount`, draft.street));
  if (!isRecordAmount(action.to, HAND_LIMITS.maxAmount)) return fail(sentence(seat, `${wanted} an amount with more than two decimals or out of range`, draft.street));
  const to = toHundredths(action.to);
  if (to > range.maxTo) return fail(sentence(seat, `${wanted} more than their stack`, draft.street));
  if (action.allIn && to !== range.maxTo) return fail(sentence(seat, 'is marked all-in but has chips left', draft.street));
  if (to < range.minTo) return fail(sentence(seat, `${wanted} less than the minimum`, draft.street));
  const increment = to - draft.currentBet;
  post(draft, seat, to - draft.bets[seat], true);
  const full = increment >= draft.raiseIncrement;
  if (full) draft.raiseIncrement = increment;
  draft.currentBet = to;
  draft.matched[seat] = to;
  draft.canRaise = activeSeats(draft).filter((s) => facesFullRaise(draft, s));
  draft.pending = clockwiseFrom(draft.seats, seat).filter((s) => s !== seat && activeSeats(draft).includes(s));
  return null;
}

/**
 * Applies one action by the seat to act. Rules: fold and call need a bet to face (a fold when
 * checking is free is also accepted); a bet or raise is "to" the total on this street, at
 * least the last full raise above the current bet unless it is the seat's whole stack; a
 * call for more than the stack is an all-in call; a seat that already acted may raise again
 * only when it faces a full raise over what it matched, counting several short all-ins
 * together (TDA rule 49-A); the street closes when every seat that can act has
 * matched the highest bet.
 */
export function applyAction(state: HandState, action: HandAction): Applied {
  const legal = legalActions(state);
  if (!legal) return wrongPhase(state, action.seat);
  if (action.seat !== legal.seat) return fail(sentence(action.seat, `acts out of turn, seat ${legal.seat} is next`, state.street));
  const draft = draftOf(state);
  const { seat } = legal;
  const aggressive = action.act === 'bet' || action.act === 'raise';
  let problem: Failure | null = null;
  if (action.act === 'fold') draft.folded.push(seat);
  else if (action.act === 'check') problem = legal.toCall > 0 ? fail(sentence(seat, 'checks while facing a bet', state.street)) : null;
  else if (action.act === 'call') problem = applyCall(draft, legal, action);
  else if (aggressive) problem = applyAggressive(draft, legal, action);
  else problem = fail(sentence(seat, 'does something that is not an action', state.street));
  if (problem) return problem;
  if (!aggressive) {
    draft.matched[seat] = draft.currentBet;
    removeFromFront(draft, seat);
  }
  advance(draft);
  return { ok: true, state: seal(draft) };
}

// ---------------------------------------------------------------- the board

function cardProblem(state: HandState, cards: readonly string[]): string | null {
  const used = new Set<string>([...state.board, ...Object.values(state.holeCards).flat()]);
  for (const card of cards) {
    if (!isCardText(card)) return 'A board card is not a card';
    if (used.has(card)) return `${card} is already in the hand`;
    used.add(card);
  }
  return null;
}

/**
 * Deals the next street: three cards for the flop, one for the turn and one for the river.
 * Cards cannot repeat or match a known hole card. After an all-in the cards are dealt
 * without betting; otherwise the first seat after the button still in the hand acts first.
 */
export function dealBoard(state: HandState, cards: readonly string[]): Applied {
  const due = cardsDue(state);
  if (!due) return fail('No cards are due');
  if (cards.length !== due.count) return fail(`The ${due.street} needs ${due.count} ${due.count === 1 ? 'card' : 'cards'}`);
  const problem = cardProblem(state, cards);
  if (problem) return fail(problem);
  const draft = draftOf(state);
  draft.board.push(...cards);
  draft.street = due.street;
  if (state.runout) {
    draft.phase = due.street === 'river' ? 'showdown' : 'board';
    return { ok: true, state: seal(draft) };
  }
  draft.phase = 'betting';
  draft.raiseIncrement = draft.bigBlind;
  draft.canRaise = activeSeats(draft);
  draft.pending = clockwiseFrom(draft.seats, draft.button).filter((seat) => draft.canRaise.includes(seat));
  return { ok: true, state: seal(draft) };
}

// ---------------------------------------------------------------- skip to a seat

export type SkipResult = { ok: true; state: HandState; actions: HandAction[] } | Failure;

/**
 * "Skip to seat": the seats between the one to act and `target` act for the player, then
 * the action is on `target`. A seat facing a bet folds. A seat that faces no bet checks
 * after the flop, and folds before it (in practice a seat before the flop always faces the
 * big blind or the straddle, so only the postflop case is reachable). Works at any point
 * in a street. Fails when `target` is not still to act on this street.
 */
export function skipToSeat(state: HandState, target: number): SkipResult {
  const index = state.pending.indexOf(target);
  if (state.phase !== 'betting' || index < 1) return fail(`Seat ${target} is not later in the order on this street`);
  const actions: HandAction[] = [];
  let current = state;
  for (const seat of state.pending.slice(0, index)) {
    const facing = current.currentBet > current.bets[seat];
    const act: ActionKind = facing || current.street === 'preflop' ? 'fold' : 'check';
    const result = applyAction(current, { seat, act });
    if (!result.ok) return result;
    actions.push({ seat, act });
    current = result.state;
  }
  return { ok: true, state: current, actions };
}
