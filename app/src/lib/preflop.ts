import {
  ALL_CANONICAL_HANDS,
  EARLY_SEATS_9MAX,
  getComboCount,
  getSeatsForFormat,
  type HandFrequencies,
  type PreflopChart,
  type PreflopDataset,
  type Seat,
  type Situation,
  type TableFormat,
} from '@schema/preflop.types';

export interface SeatMetadata {
  seat: Seat;
  fullName: string;
  dualLabel9Max?: string;
  dualLabel6Max?: string;
  isEarly9Max: boolean;
}

const SEAT_META: Record<Seat, SeatMetadata> = {
  UTG: {
    seat: 'UTG',
    fullName: 'Under the Gun',
    dualLabel6Max: 'UTG (LJ in 9-max)',
    isEarly9Max: true,
  },
  'UTG+1': { seat: 'UTG+1', fullName: 'Under the Gun +1', isEarly9Max: true },
  'UTG+2': { seat: 'UTG+2', fullName: 'Under the Gun +2', isEarly9Max: true },
  LJ: {
    seat: 'LJ',
    fullName: 'Lojack',
    dualLabel9Max: 'LJ (UTG in 6-max)',
    isEarly9Max: false,
  },
  HJ: { seat: 'HJ', fullName: 'Hijack', isEarly9Max: false },
  CO: { seat: 'CO', fullName: 'Cutoff', isEarly9Max: false },
  BTN: { seat: 'BTN', fullName: 'Button', isEarly9Max: false },
  SB: { seat: 'SB', fullName: 'Small Blind', isEarly9Max: false },
  BB: { seat: 'BB', fullName: 'Big Blind', isEarly9Max: false },
};

export function getSeatMetadata(seat: Seat, format: TableFormat): SeatMetadata {
  const base = SEAT_META[seat];
  return {
    ...base,
    isEarly9Max:
      format === '9max' && EARLY_SEATS_9MAX.includes(seat as (typeof EARLY_SEATS_9MAX)[number]),
  };
}

export function getSeatDisplayLabel(seat: Seat, format: TableFormat): string {
  const meta = getSeatMetadata(seat, format);
  if (format === '9max' && meta.dualLabel9Max) return meta.dualLabel9Max;
  if (format === '6max' && meta.dualLabel6Max) return meta.dualLabel6Max;
  return seat;
}

export function getValidHeroSeats(format: TableFormat, situation: Situation): Seat[] {
  const seats = getSeatsForFormat(format);
  if (situation === 'open') return seats.filter((seat) => seat !== 'BB');
  if (situation === 'facing-open') return seats.slice(1);
  return seats.slice(0, -1);
}

export function getValidVillainSeats(
  format: TableFormat,
  heroSeat: Seat,
  situation: Situation,
): Seat[] {
  if (situation === 'open') return [];
  const seats = getSeatsForFormat(format);
  const heroIdx = seats.indexOf(heroSeat);
  if (heroIdx === -1) return [];
  return situation === 'facing-open' ? seats.slice(0, heroIdx) : seats.slice(heroIdx + 1);
}

export function mapSeatAcrossFormats(seat: Seat, nextFormat: TableFormat): Seat {
  if (nextFormat === '9max') {
    return seat === 'UTG' ? 'LJ' : seat;
  }
  if (seat === 'UTG+1' || seat === 'UTG+2' || seat === 'LJ') {
    return 'UTG';
  }
  return seat;
}

export { classifyOpen, type OpenState } from './charts';

export function findChart(
  dataset: PreflopDataset,
  heroSeat: Seat,
  situation: Situation,
  villainSeat: Seat | null,
): PreflopChart | undefined {
  return dataset.charts.find(
    (chart) =>
      chart.heroSeat === heroSeat &&
      chart.situation === situation &&
      chart.villainSeat === (situation === 'open' ? null : villainSeat),
  );
}

export interface RangeSummary {
  allinPct: number;
  raisePct: number;
  callPct: number;
  foldPct: number;
  playedPct: number;
  playedCombos: number;
}

const TOTAL_COMBOS = 1326;

export function computeRangeSummary(chart: PreflopChart): RangeSummary {
  let allinCombos = 0;
  let raiseCombos = 0;
  let callCombos = 0;
  let foldCombos = 0;

  for (const hand of ALL_CANONICAL_HANDS) {
    const freq = chart.hands[hand];
    if (!freq) continue;
    const combos = getComboCount(hand);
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

export type DominantAction = 'allin' | 'raise' | 'call' | 'fold';

export interface HandStrategyClassification {
  dominant: DominantAction;
  dominantFrequency: number;
  isMixed: boolean;
}

const MIXED_THRESHOLD = 95;

export function classifyHandStrategy(freq: HandFrequencies): HandStrategyClassification {
  const entries: Array<[DominantAction, number]> = [
    ['allin', freq.allin ?? 0],
    ['raise', freq.raise],
    ['call', freq.call],
    ['fold', freq.fold],
  ];
  entries.sort((a, b) => b[1] - a[1]);
  const [dominant, dominantFrequency] = entries[0];
  const nonZeroCount = entries.filter(([, pct]) => pct >= 5).length;
  return {
    dominant,
    dominantFrequency,
    isMixed: dominantFrequency < MIXED_THRESHOLD && nonZeroCount > 1,
  };
}

export function getHandTypeDescription(hand: string): string {
  if (hand.length === 2) return 'Pocket pair (6 combos)';
  return hand.endsWith('s') ? 'Suited hand (4 combos)' : 'Offsuit hand (12 combos)';
}

export function describeHandGuidance(
  hand: string,
  freq: HandFrequencies,
  raiseLabel: string,
  allinLabel = 'All-In',
): string {
  const { dominant, dominantFrequency, isMixed } = classifyHandStrategy(freq);
  const labelFor = (action: DominantAction): string => {
    if (action === 'allin') return allinLabel.toLowerCase();
    if (action === 'raise') return raiseLabel.toLowerCase();
    return action;
  };
  const actionText = labelFor(dominant);

  if (!isMixed) {
    return `Pure ${actionText}: play ${hand} as a ${actionText} every time in this spot.`;
  }

  const parts: string[] = [];
  if ((freq.allin ?? 0) > 0) parts.push(`${allinLabel.toLowerCase()} ${Math.round(freq.allin ?? 0)}%`);
  if (freq.raise > 0) parts.push(`${raiseLabel.toLowerCase()} ${Math.round(freq.raise)}%`);
  if (freq.call > 0) parts.push(`call ${Math.round(freq.call)}%`);
  if (freq.fold > 0) parts.push(`fold ${Math.round(freq.fold)}%`);

  return `Mixed border hand (${parts.join(', ')}). Simplifying to ${actionText} (${Math.round(dominantFrequency)}%) is a solid beginner baseline.`;
}
