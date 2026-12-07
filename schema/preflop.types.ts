export type TableFormat = '6max' | '9max';

export type Seat6Max = 'UTG' | 'HJ' | 'CO' | 'BTN' | 'SB' | 'BB';

export type Seat9Max =
  | 'UTG'
  | 'UTG+1'
  | 'UTG+2'
  | 'LJ'
  | 'HJ'
  | 'CO'
  | 'BTN'
  | 'SB'
  | 'BB';

export type Seat = Seat6Max | Seat9Max;

export type Situation = 'open' | 'facing-open' | 'facing-3bet';

export interface HandFrequencies {
  raise: number;
  call: number;
  fold: number;
}

export interface RakeProfile {
  label: string;
  percentage: number;
  capBb: number;
  environment: 'online' | 'live';
}

export interface RangeSourceMetadata {
  status: 'dev-placeholder' | 'cleared';
  label: string;
  clearedDate: string | null;
}

export interface PreflopChart {
  id: string;
  format: TableFormat;
  heroSeat: Seat;
  villainSeat: Seat | null;
  situation: Situation;
  raiseLabel: string;
  isReusedApproximation: boolean;
  summaryNote: string;
  hands: Record<string, HandFrequencies>;
}

export interface PreflopDataset {
  schemaVersion: 1;
  format: TableFormat;
  stackBb: 100;
  rakeProfile: RakeProfile;
  source: RangeSourceMetadata;
  isDevPlaceholder: boolean;
  charts: PreflopChart[];
}

export const RANKS = ['A', 'K', 'Q', 'J', 'T', '9', '8', '7', '6', '5', '4', '3', '2'] as const;

export const SEATS_6MAX: readonly Seat6Max[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];

export const SEATS_9MAX: readonly Seat9Max[] = [
  'UTG',
  'UTG+1',
  'UTG+2',
  'LJ',
  'HJ',
  'CO',
  'BTN',
  'SB',
  'BB',
];

export const EARLY_SEATS_9MAX: readonly Seat9Max[] = ['UTG', 'UTG+1', 'UTG+2'];

export function getSeatsForFormat(format: TableFormat): readonly Seat[] {
  return format === '6max' ? SEATS_6MAX : SEATS_9MAX;
}

export function buildAllCanonicalHands(): string[] {
  const hands: string[] = [];
  for (let row = 0; row < RANKS.length; row++) {
    for (let col = 0; col < RANKS.length; col++) {
      if (row === col) {
        hands.push(`${RANKS[row]}${RANKS[col]}`);
      } else if (row < col) {
        hands.push(`${RANKS[row]}${RANKS[col]}s`);
      } else {
        hands.push(`${RANKS[col]}${RANKS[row]}o`);
      }
    }
  }
  return hands;
}

export const ALL_CANONICAL_HANDS: readonly string[] = buildAllCanonicalHands();

export function getComboCount(hand: string): number {
  if (hand.length === 2) return 6;
  return hand.endsWith('s') ? 4 : 12;
}
