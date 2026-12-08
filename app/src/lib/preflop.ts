import {
  ALL_CANONICAL_HANDS,
  getComboCount,
  getOpeningSeatsForFormat,
  RANKS,
  type PreflopChart,
  type PreflopDataset,
  type Seat,
  type Seat6Max,
  type Seat9Max,
  type TableFormat,
} from '@schema/preflop.types';
import { findOpenChart, raiseFrequency } from './charts';

export { classifyOpen, type OpenState } from './charts';

/** The seats that have an opening chart. The big blind never opens. */
export type OpeningSeat = Exclude<Seat6Max, 'BB'>;

/** Every seat with an opening chart in either table format (all but the big blind). */
export type AnyOpeningSeat = Exclude<Seat, 'BB'>;

export interface SeatInfo {
  seat: Seat;
  /** Plain name, for example "cutoff". Lower case so it reads inside a sentence. */
  name: string;
  /** Short label with the name spelled out, for example "CO (cutoff)". */
  label: string;
  /** One line on where the seat sits, for a beginner. */
  gloss: string;
}

const SEAT_INFO: Record<Seat6Max, SeatInfo> = {
  UTG: {
    seat: 'UTG',
    name: 'under the gun',
    label: 'UTG (under the gun)',
    gloss: 'First to act before the flop. Five players are still to act behind you.',
  },
  HJ: {
    seat: 'HJ',
    name: 'hijack',
    label: 'HJ (hijack)',
    gloss: 'Two seats before the button. Four players are still to act behind you.',
  },
  CO: {
    seat: 'CO',
    name: 'cutoff',
    label: 'CO (cutoff)',
    gloss: 'The seat just before the button. Three players are still to act behind you.',
  },
  BTN: {
    seat: 'BTN',
    name: 'button',
    label: 'BTN (button)',
    gloss: 'Last to act after the flop, the best seat. Only the two blinds are left to act.',
  },
  SB: {
    seat: 'SB',
    name: 'small blind',
    label: 'SB (small blind)',
    gloss: 'You have half a big blind in already. Only the big blind is left to act.',
  },
  BB: {
    seat: 'BB',
    name: 'big blind',
    label: 'BB (big blind)',
    gloss: 'The last blind. The hand is over if everyone folds to you.',
  },
};

/** Nine-seat tables: the early seats are new, and the player counts behind them differ. */
const SEAT_INFO_9MAX: Record<Seat9Max, SeatInfo> = {
  ...SEAT_INFO,
  UTG: {
    seat: 'UTG',
    name: 'under the gun',
    label: 'UTG (under the gun)',
    gloss: 'First to act before the flop. Eight players are still to act behind you.',
  },
  'UTG+1': {
    seat: 'UTG+1',
    name: 'under the gun plus one',
    label: 'UTG+1 (under the gun plus one)',
    gloss: 'The second seat to act before the flop. Seven players are still to act behind you.',
  },
  'UTG+2': {
    seat: 'UTG+2',
    name: 'under the gun plus two',
    label: 'UTG+2 (under the gun plus two)',
    gloss: 'The third seat to act before the flop. Six players are still to act behind you.',
  },
  LJ: {
    seat: 'LJ',
    name: 'lojack',
    label: 'LJ (lojack)',
    gloss: 'The seat just before the hijack. Five players are still to act behind you.',
  },
};

/** The five seats with an opening chart at a six-seat table, first to act first. */
export const OPENING_SEATS: readonly OpeningSeat[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB'];

/** The seats with an opening chart at a table of this format, first to act first. */
export function openingSeats(format: TableFormat = '6max'): readonly AnyOpeningSeat[] {
  return getOpeningSeatsForFormat(format);
}

/** Why the big blind cannot be picked, in one line. */
export const BB_REASON = 'The big blind never opens: if everyone folds, the hand is over.';

/** "Raise to 2.5bb" becomes "Raise to 2.5 big blinds", for sentences that show a chart label. */
export function spellOutBigBlinds(label: string): string {
  return label.replace(/(\d+(?:\.\d+)?)bb\b/g, '$1 big blinds');
}

/** Name, label and gloss for a seat. The gloss counts players, so it depends on the format. */
export function getSeatInfo(seat: Seat, format: TableFormat = '6max'): SeatInfo {
  if (format === '6max' && seat in SEAT_INFO) return SEAT_INFO[seat as Seat6Max];
  return SEAT_INFO_9MAX[seat];
}

/** The seat as it reads after "From", for example "the cutoff" or "under the gun plus one". */
export function seatPhrase(seat: Seat): string {
  const { name } = SEAT_INFO_9MAX[seat];
  return seat.startsWith('UTG') ? name : `the ${name}`;
}

/** The canonical hand label for a grid position: pairs on the diagonal, suited above it, offsuit below. */
export function handAt(row: number, col: number): string {
  if (row === col) return `${RANKS[row]}${RANKS[col]}`;
  if (row < col) return `${RANKS[row]}${RANKS[col]}s`;
  return `${RANKS[col]}${RANKS[row]}o`;
}

const RANK_NAME: Record<string, string> = {
  A: 'Ace',
  K: 'King',
  Q: 'Queen',
  J: 'Jack',
  T: 'Ten',
  '9': 'Nine',
  '8': 'Eight',
  '7': 'Seven',
  '6': 'Six',
  '5': 'Five',
  '4': 'Four',
  '3': 'Three',
  '2': 'Two',
};

const PAIR_PLURAL: Record<string, string> = {
  A: 'Aces',
  K: 'Kings',
  Q: 'Queens',
  J: 'Jacks',
  T: 'Tens',
  '9': 'Nines',
  '8': 'Eights',
  '7': 'Sevens',
  '6': 'Sixes',
  '5': 'Fives',
  '4': 'Fours',
  '3': 'Threes',
  '2': 'Twos',
};

/** A hand written out: "KTs" is "King Ten suited", "99" is "Pair of Nines". */
export function handName(hand: string): string {
  const high = hand[0];
  const low = hand[1];
  if (hand.length === 2) return `Pair of ${PAIR_PLURAL[high]}`;
  const kind = hand[2] === 's' ? 'suited' : 'offsuit';
  return `${RANK_NAME[high]} ${RANK_NAME[low]} ${kind}`;
}

/** How many of the 1,326 two-card hands this hand label covers: pairs 6, suited 4, offsuit 12. */
export function comboCount(hand: string): number {
  return getComboCount(hand);
}

export const TOTAL_COMBOS = 1326;

/**
 * The share of all 1,326 starting hands a chart raises, from 0 to 100. Each hand counts by
 * its combinations (pairs 6, suited 4, offsuit 12) and by how often it is raised.
 */
export function openingPercentage(chart: Pick<PreflopChart, 'hands'>): number {
  let raised = 0;
  for (const hand of ALL_CANONICAL_HANDS) {
    const freq = chart.hands[hand];
    if (!freq) continue;
    raised += (comboCount(hand) * raiseFrequency(freq)) / 100;
  }
  return (raised / TOTAL_COMBOS) * 100;
}

/**
 * The share of hands each seat of the dataset raises at one table raise size, as text such
 * as "27%". A seat with no chart at that size is left out.
 */
export function seatOpeningShares(dataset: PreflopDataset, openSizeBb: number): Map<Seat, string> {
  const shares = new Map<Seat, string>();
  for (const seat of openingSeats(dataset.format)) {
    const chart = findOpenChart(dataset, seat, openSizeBb);
    if (chart) shares.set(seat, formatPercent(openingPercentage(chart)));
  }
  return shares;
}

/** A percentage for people: whole numbers, with "under 1%" for a tiny share. */
export function formatPercent(pct: number): string {
  if (pct > 0 && pct < 1) return 'under 1%';
  return `${Math.round(pct)}%`;
}

export interface RangeSummary {
  allinPct: number;
  raisePct: number;
  callPct: number;
  foldPct: number;
  playedPct: number;
  playedCombos: number;
}

/** Combination-weighted action shares of any chart, each 0 to 100. Used by the data checks. */
export function computeRangeSummary(chart: PreflopChart): RangeSummary {
  let allinCombos = 0;
  let raiseCombos = 0;
  let callCombos = 0;
  let foldCombos = 0;

  for (const hand of ALL_CANONICAL_HANDS) {
    const freq = chart.hands[hand];
    if (!freq) continue;
    const combos = comboCount(hand);
    allinCombos += (combos * (freq.allin ?? 0)) / 100;
    raiseCombos += (combos * freq.raise) / 100;
    callCombos += (combos * freq.call) / 100;
    foldCombos += (combos * freq.fold) / 100;
  }

  const playedCombos = allinCombos + raiseCombos + callCombos;
  return {
    allinPct: (allinCombos / TOTAL_COMBOS) * 100,
    raisePct: (raiseCombos / TOTAL_COMBOS) * 100,
    callPct: (callCombos / TOTAL_COMBOS) * 100,
    foldPct: (foldCombos / TOTAL_COMBOS) * 100,
    playedPct: (playedCombos / TOTAL_COMBOS) * 100,
    playedCombos,
  };
}
