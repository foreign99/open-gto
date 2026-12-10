import { formatHundredths, potTotal, type HandState } from '../../lib/hands';
import { longName } from '../../lib/hand-builder/layout';
import type { SeatModel, TableModel } from './table-engine';

/** The seats clockwise from `first`, which comes first (and is drawn at the bottom). */
export function rotateFrom(seats: readonly number[], first: number): number[] {
  const at = Math.max(0, seats.indexOf(first));
  return [...seats.slice(at), ...seats.slice(0, at)];
}

export interface ModelInput {
  state: HandState;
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
  /** Opponent cards turned face up. */
  faces?: Readonly<Record<number, readonly string[]>>;
  winners?: readonly number[];
  /** What a screen reader hears for a seat, when the default is not right. */
  ariaFor?: (seat: number, plain: string) => string;
}

/** Everything the table draws, worked out from an engine state. */
export function tableModel(input: ModelInput): TableModel {
  const { state, names, hero, started } = input;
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
    const status = folded ? 'folded' : allin ? 'all-in' : `${formatHundredths(state.stacks[seat])} big blinds behind`;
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
      stack: formatHundredths(state.stacks[seat]),
      stackU: state.stacks[seat],
      face,
      backs: started && seat !== hero && !folded && !face,
      put: folded ? 0 : state.bets[seat],
      putText: formatHundredths(state.bets[seat]),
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
    pot: started ? formatHundredths(potTotal(state)) : null,
    potGone: winners.size > 0,
    board,
    boardTotal: input.boardTotal ?? board.length,
    heroCards: input.heroCards,
    heroShow: input.heroShow ?? true,
    heroActive: input.heroActive ?? null,
    heroTap: input.heroTap ?? false,
    acting: input.acting ?? null,
  };
}

/** A table before the first action: the blinds are posted, nothing else is in front of anyone. For the screen before the hand starts. */
export function idleState(seatCount: number, button: number, stackHundredths: number): HandState {
  const seats = Array.from({ length: seatCount }, (_, i) => i + 1);
  const zero = Object.fromEntries(seats.map((seat) => [seat, 0]));
  const posted: Record<number, number> = { ...zero, 1: 50, 2: 100 };
  return {
    seats,
    button,
    bigBlind: 100,
    street: 'preflop',
    phase: 'betting',
    board: [],
    stacks: Object.fromEntries(seats.map((seat) => [seat, stackHundredths - posted[seat]])),
    bets: posted,
    invested: posted,
    dead: zero,
    folded: [],
    allIn: [],
    pending: [],
    toAct: null,
    currentBet: 0,
    raiseIncrement: 100,
    canRaise: [],
    matched: {},
    runout: false,
    holeCards: {},
  };
}
