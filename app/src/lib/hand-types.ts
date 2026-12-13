/**
 * The twelve hand types of "Play a hand" and the share of each action inside each type.
 *
 * A type's share is weighted, not averaged over hands: each hand counts by its combinations
 * (6 for a pair, 4 suited, 12 offsuit) times how often the seat holds it at the spot (1 on an
 * opening chart, the stored weight on a chart facing a raise). That is the same weighting as the
 * chart's own totals bar, so the twelve types add back up to it.
 */
import { RANKS } from '@schema/preflop.types';
import type { PlayAction, PlayChartRef } from './hand-play';
import { playCells } from './hand-play';

export interface HandType {
  id: string;
  name: string;
  /** One short line saying which hands are in the type. */
  what: string;
  has: (hand: string) => boolean;
}

/** Rank position, 0 for the ace down to 12 for the deuce. */
const at = (rank: string | undefined): number => RANKS.indexOf((rank ?? '') as (typeof RANKS)[number]);

interface Parts {
  high: number;
  low: number;
  kind: 'pair' | 'suited' | 'offsuit';
}

function parts(hand: string): Parts {
  const high = at(hand[0]);
  const low = at(hand[1]);
  const kind = high === low ? 'pair' : hand[2] === 's' ? 'suited' : 'offsuit';
  return { high, low, kind };
}

const makeType = (id: string, name: string, what: string, test: (p: Parts) => boolean): HandType => ({
  id,
  name,
  what,
  has: (hand) => test(parts(hand)),
});

/** Rank positions: A 0, K 1, Q 2, J 3, T 4, 9 5, 8 6, 7 7, 6 8, 5 9. */
export const HAND_TYPES: readonly HandType[] = [
  makeType('big-pairs', 'Big pairs', 'QQ and better', (p) => p.kind === 'pair' && p.high <= 2),
  makeType('middle-pairs', 'Middle pairs', '77 to JJ', (p) => p.kind === 'pair' && p.high >= 3 && p.high <= 7),
  makeType('small-pairs', 'Small pairs', '22 to 66', (p) => p.kind === 'pair' && p.high >= 8),
  makeType('big-suited-aces', 'Big suited aces', 'ATs and better', (p) => p.kind === 'suited' && p.high === 0 && p.low <= 4),
  makeType('middle-suited-aces', 'Middle suited aces', 'A6s to A9s', (p) => p.kind === 'suited' && p.high === 0 && p.low >= 5 && p.low <= 8),
  makeType('wheel-suited-aces', 'Wheel suited aces', 'A2s to A5s', (p) => p.kind === 'suited' && p.high === 0 && p.low >= 9),
  makeType('suited-broadway', 'Suited broadway', 'two suited cards, ten or higher, no ace', (p) => p.kind === 'suited' && p.high > 0 && p.low <= 4),
  makeType(
    'suited-connectors',
    'Suited connectors',
    'suited, at most one gap, below a ten',
    (p) => p.kind === 'suited' && p.high > 0 && p.low > 4 && p.low - p.high <= 2,
  ),
  makeType('other-suited', 'Other suited', 'every other suited hand', (p) => p.kind === 'suited' && p.high > 0 && p.low > 4 && p.low - p.high > 2),
  makeType('offsuit-aces', 'Offsuit aces', 'any offsuit ace', (p) => p.kind === 'offsuit' && p.high === 0),
  makeType(
    'offsuit-broadway',
    'Offsuit broadway',
    'two offsuit cards, ten or higher, no ace',
    (p) => p.kind === 'offsuit' && p.high > 0 && p.low <= 4,
  ),
  makeType('other-offsuit', 'Other offsuit', 'every other offsuit hand', (p) => p.kind === 'offsuit' && p.high > 0 && p.low > 4),
];

export function handTypeById(id: string): HandType | undefined {
  return HAND_TYPES.find((type) => type.id === id);
}

export interface HandTypeRow {
  type: HandType;
  /** Share of each action, 0 to 100, weighted by combinations and how often the hands reach the spot. */
  shares: Record<PlayAction, number>;
  top: PlayAction;
  /** Stored hands that count in the type. */
  hands: number;
  /** Combinations that count, each times its weight. */
  combos: number;
}

const ORDER: readonly PlayAction[] = ['fold', 'call', 'raise', 'allin'];

/**
 * One row per type the seat holds at the spot. A type with no hand in range is left out.
 * A hand the seat almost never holds here (weight under 0.05) is skipped, as in the grid.
 */
export function handTypeRows(ref: PlayChartRef): HandTypeRow[] {
  const cells = playCells(ref);
  const rows: HandTypeRow[] = [];
  for (const type of HAND_TYPES) {
    const sums: Record<PlayAction, number> = {
      fold: 0,
      call: 0,
      raise: 0,
      allin: 0,
    };
    let weight = 0;
    let hands = 0;
    for (const { hand, cell } of cells) {
      if (!cell || !cell.inRange || !type.has(hand)) continue;
      const w = cell.combos * cell.weight;
      weight += w;
      hands += 1;
      for (const action of ORDER) sums[action] += cell.shares[action] * w;
    }
    if (weight <= 0) continue;
    const shares = {
      fold: sums.fold / weight,
      call: sums.call / weight,
      raise: sums.raise / weight,
      allin: sums.allin / weight,
    };
    let top: PlayAction = 'fold';
    for (const action of ORDER) if (shares[action] > shares[top]) top = action;
    rows.push({ type, shares, top, hands, combos: weight });
  }
  return rows;
}
