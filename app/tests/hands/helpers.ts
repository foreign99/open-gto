import type { ActionKind, Hand, HandAction, HandStreet, HoleCards, PotWinners, Street } from '@schema/hand.types';
import { isCardText } from '../../src/lib/cards';

export interface HandSpec {
  /** Seat numbers dealt in. Default 1 to `tableSize`. */
  seats?: number[];
  tableSize?: number;
  button?: number;
  /** One stack for everyone, or a map by seat. Default 100. */
  stacks?: number | Record<number, number>;
  heroSeat?: number;
  heroCards?: string;
  smallBlind?: number;
  bigBlind?: number;
  ante?: { type: 'none' | 'every' | 'bb'; amount: number };
  straddle?: number | null;
  unit?: 'bb' | 'chips';
  /**
   * Actions and cards as text, left to right. `4:f` folds, `4:x` checks, `4:c` calls,
   * `4:b1.8` bets to 1.8, `4:r2.5` raises to 2.5, a trailing `!` marks all-in (`4:r100!`).
   * A card such as `Qs` is part of the next street's cards; the street closes when its cards
   * are all there (3, then 1, then 1). `/` is ignored.
   */
  script?: string;
  status?: Hand['status'];
  shown?: { seat: number; cards: string | null; mucked?: boolean }[];
  winners?: PotWinners[];
  seatCards?: Record<number, string>;
}

const ACTS: Record<string, ActionKind> = { f: 'fold', x: 'check', c: 'call', b: 'bet', r: 'raise' };
const NEXT: Record<string, Street> = { preflop: 'flop', flop: 'turn', turn: 'river' };

export const pair = (text: string): HoleCards => [text.slice(0, 2), text.slice(2, 4)];

export function parseActionToken(token: string): HandAction {
  const match = /^(\d+):([fxcbr])([\d.]*)(!?)$/.exec(token);
  if (!match) throw new Error(`bad action token ${token}`);
  const action: { seat: number; act: ActionKind; to?: number; allIn?: true } = { seat: Number(match[1]), act: ACTS[match[2]] };
  if (match[3]) action.to = Number(match[3]);
  if (match[4]) action.allIn = true;
  return action;
}

/** The streets of a hand from a script (see `HandSpec.script`). */
export function streetsFromScript(script: string): HandStreet[] {
  const streets: { street: Street; cards?: string[]; actions: HandAction[] }[] = [{ street: 'preflop', actions: [] }];
  let board: string[] = [];
  let current = streets[0];
  for (const token of script.split(/\s+/).filter((t) => t && t !== '/')) {
    if (isCardText(token)) {
      board.push(token);
      const need = current.street === 'preflop' ? 3 : 1;
      if (board.length === need) {
        current = { street: NEXT[current.street], cards: board, actions: [] };
        streets.push(current);
        board = [];
      }
    } else current.actions.push(parseActionToken(token));
  }
  return streets.filter((s) => s.actions.length > 0 || s.cards);
}

export function makeHand(spec: HandSpec = {}): Hand {
  const tableSize = spec.tableSize ?? 6;
  const seats = spec.seats ?? Array.from({ length: tableSize }, (_, i) => i + 1);
  const stackOf = (seat: number): number =>
    typeof spec.stacks === 'object' ? (spec.stacks[seat] ?? 100) : (spec.stacks ?? 100);
  const bigBlind = spec.bigBlind ?? 1;
  return {
    format: 'gto-libre-hand',
    schemaVersion: 1,
    minReaderVersion: 1,
    id: '0b8f2a64-4c1e-4f7a-9d55-2f0c3e1a7b90',
    rev: 1,
    createdAt: '2026-12-09T21:14:03.120Z',
    updatedAt: '2026-12-09T21:15:10.480Z',
    status: spec.status ?? 'complete',
    kind: 'played',
    playedOn: '2026-12-09',
    title: '',
    game: {
      variant: 'nlhe',
      tableSize,
      unit: spec.unit ?? 'bb',
      smallBlind: spec.smallBlind ?? bigBlind / 2,
      bigBlind,
      ante: spec.ante ?? { type: 'none', amount: 0 },
      straddle: spec.straddle ? { amount: spec.straddle } : null,
      stakesLabel: '',
    },
    button: spec.button ?? seats[seats.length - 3 < 0 ? 0 : seats.length - 3],
    seats: seats.map((seat) => {
      const cards = seat === spec.heroSeat && spec.heroCards ? pair(spec.heroCards) : spec.seatCards?.[seat] ? pair(spec.seatCards[seat]) : null;
      return { seat, stack: stackOf(seat), ...(seat === spec.heroSeat ? { hero: true as const } : {}), cards };
    }),
    streets: streetsFromScript(spec.script ?? ''),
    showdown: {
      shown: (spec.shown ?? []).map((s) => ({ seat: s.seat, cards: s.cards ? pair(s.cards) : null, mucked: s.mucked ?? false })),
      winners: spec.winners ?? [],
    },
    notes: '',
    actionNotes: [],
    tags: [],
    links: { lessons: [], spots: [] },
  };
}

/** Hand A from the plan: single raised pot, big blind wins the river. */
export const HAND_A_SCRIPT = '1:f 2:f 3:f 4:r2.5 5:f 6:c / Qs 7d 2c / 6:x 4:b1.8 6:c / 5h / 6:x 4:x / 2d / 6:b6.8 4:c';
/** Hand B from the plan: three-bet pot that ends on the flop. */
export const HAND_B_SCRIPT = '1:f 2:f 3:r2.5 4:r7.5 5:f 6:f 3:c / Kh 8c 3d / 3:x 4:b5.4 3:f';

export function handA(): Hand {
  return makeHand({ heroSeat: 4, heroCards: 'AhKd', script: HAND_A_SCRIPT, winners: [{ pot: 0, seats: [6] }], shown: [{ seat: 6, cards: null }] });
}

export function handB(): Hand {
  return makeHand({ heroSeat: 4, heroCards: 'AsQs', script: HAND_B_SCRIPT });
}
