import { createHand, formatAmount, potTotal, unitWord, type DisplayUnit, type HandState } from '../../lib/hands';
import { handSetupOf, stackOf, type EntrySetup } from '../../lib/hand-builder/entry';
import { longName } from '../../lib/hand-builder/layout';
import type { SeatModel, TableModel } from './table-engine';

/** The seats clockwise from `first`, which comes first (and is drawn at the bottom). */
export function rotateFrom(seats: readonly number[], first: number): number[] {
  const at = Math.max(0, seats.indexOf(first));
  return [...seats.slice(at), ...seats.slice(0, at)];
}

export interface ModelInput {
  state: HandState;
  /** Display unit for stacks, bets, and pot. Defaults to big blinds. */
  unit?: DisplayUnit;
  /** Position name of each seat. */
  names: Readonly<Record<number, string>>;
  /** The hero's seat, or null before it is chosen. */
  hero: number | null;
  /** False until the seat and both cards are known: no pot and no card backs yet. */
  started: boolean;
  acting?: number | null;
  tappable?: ReadonlySet<number>;
  pressed?: (seat: number) => boolean;
  heroCards: readonly (string | null)[];
  heroShow?: boolean;
  heroActive?: number | null;
  heroTap?: boolean;
  /** Board slots to draw, filled or not. Defaults to the cards dealt. */
  boardTotal?: number;
  /** Cards on the board that are still being picked. */
  extraBoard?: readonly string[];
  /** True when dealt board cards can be tapped to replace them. */
  boardTap?: boolean;
  /** Index of the dealt board card currently being replaced (0..4). */
  boardActive?: number | null;
  /** Opponent cards turned face up. */
  faces?: Readonly<Record<number, readonly string[]>>;
  winners?: readonly number[];
  /** What a screen reader hears for a seat, when the default is not right. */
  ariaFor?: (seat: number, plain: string) => string;
}

/** Everything the table draws, worked out from an engine state. */
export function tableModel(input: ModelInput): TableModel {
  const { state, names, hero, started } = input;
  const unit: DisplayUnit = input.unit ?? 'bb';
  const n = state.seats.length;
  const winners = new Set(input.winners ?? []);
  const order = rotateFrom(state.seats, hero ?? state.button);
  const seats: Record<number, SeatModel> = {};
  for (const seat of state.seats) {
    const folded = state.folded.includes(seat);
    const allin = state.allIn.includes(seat) && !folded;
    const faceCards = input.faces?.[seat];
    const face = !folded && seat !== hero && faceCards?.length === 2 ? faceCards : null;
    const label = names[seat] ?? `S${seat}`;
    const acting = input.acting === seat;
    const tap = input.tappable?.has(seat) ?? false;
    const won = winners.has(seat);
    const stackText = formatAmount(state.stacks[seat], unit, 'short');
    const spokenStack = unit === 'usd' ? `${stackText} behind` : `${stackText} ${unitWord(unit)} behind`;
    const status = folded ? 'folded' : allin ? 'all-in' : spokenStack;
    const plain = `${longName(label)}${seat === hero ? ', you' : ''}, ${status}${acting ? ', to act' : ''}${won ? ', winner' : ''}${tap ? '. Skip to this seat' : ''}`;
    seats[seat] = {
      hero: seat === hero,
      folded,
      allin,
      acting,
      winner: won,
      tap,
      pressed: input.pressed ? input.pressed(seat) : undefined,
      label,
      stack: stackText,
      stackU: state.stacks[seat],
      face,
      backs: started && seat !== hero && !folded && !face,
      put: folded ? 0 : state.bets[seat],
      putText: formatAmount(state.bets[seat], unit, 'short'),
      tag: won ? 'Winner' : '',
      aria: input.ariaFor ? input.ariaFor(seat, plain) : plain,
    };
  }
  const board = [...state.board, ...(input.extraBoard ?? [])];
  return {
    n,
    hero: hero ?? state.button,
    button: state.button,
    order,
    seats,
    pot: started ? formatAmount(potTotal(state), unit, 'short') : null,
    potUnit: unit,
    potGone: winners.size > 0,
    board,
    boardTotal: input.boardTotal ?? board.length,
    boardTap: input.boardTap ?? false,
    boardActive: input.boardActive ?? null,
    heroCards: input.heroCards,
    heroShow: input.heroShow ?? true,
    heroActive: input.heroActive ?? null,
    heroTap: input.heroTap ?? false,
    acting: input.acting ?? null,
  };
}

/**
 * A table before the first action, for the screen before the hand starts: the blinds, ante and
 * straddle from the settings are posted by the engine itself, nothing else is in front of anyone.
 */
export function idleState(setup: EntrySetup): HandState {
  const hand = handSetupOf({ ...setup, heroSeat: null });
  const created = createHand(hand);
  if (created.ok) return created.state;
  // Settings the engine refuses (a stack smaller than the blinds) still need a table to draw.
  const seats = hand.seats.map((seat) => seat.seat);
  const zero = Object.fromEntries(seats.map((seat) => [seat, 0]));
  return {
    seats,
    button: hand.button,
    bigBlind: Math.round(setup.bigBlind * 100),
    street: 'preflop',
    phase: 'betting',
    board: [],
    stacks: Object.fromEntries(seats.map((seat) => [seat, Math.round(stackOf(setup, seat) * 100)])),
    bets: zero,
    invested: zero,
    dead: zero,
    folded: [],
    allIn: [],
    pending: [],
    toAct: null,
    currentBet: 0,
    raiseIncrement: Math.round(setup.bigBlind * 100),
    canRaise: [],
    matched: {},
    runout: false,
    holeCards: {},
  };
}
