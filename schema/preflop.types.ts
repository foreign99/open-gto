export type GameType = 'cash' | 'mtt';

export type TableFormat = '6max' | '9max';

export type StackDepthBb = 20 | 40 | 60 | 100;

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
  allin?: number;
  call: number;
  fold: number;
  /**
   * Opening charts only. Big blinds gained per deal by raising instead of folding (the best
   * non-fold action minus folding); negative when folding is worth more. Null when the
   * solver did not store the hand. Absent on charts without values.
   */
  evGapBb?: number | null;
  /** True when the absolute `evGapBb` is under the chart's close-mark threshold. */
  close?: boolean;
  /**
   * Opening charts from the r03 solve on. Big blinds per hand for each action the solve stored,
   * relative to folding (fold is 0). Null when the hand was not stored. Not shown in the app yet.
   */
  evBb?: Partial<Record<'fold' | 'call' | 'raise' | 'allin', number | null>> | null;
}

/** The close-mark threshold, in big blinds, that the solved six-player charts use. */
export const CLOSE_MARK_THRESHOLD_BB = 0.05;

export interface RakeProfile {
  label: string;
  percentage: number;
  capBb: number;
  environment: 'online' | 'live' | 'mtt-chipev';
}

/** One named trust check recorded with a solved dataset. */
export interface ProvenanceCheck {
  name: string;
  passed: boolean;
  detail: string;
}

/** How the close mark was set on a dataset: the threshold and the rule in words. */
export interface CloseMarkRule {
  thresholdBb: number;
  rule?: string;
  thresholdSource?: string;
}

/** Close-mark figures for one chart. */
export interface ChartCloseMark {
  thresholdBb: number;
  closeHandClasses: number;
  closeCombos: number;
  /** Hands a named note calls close that carry no mark. Only on charts that have a named note. */
  namedNoteHandsNotMarkedClose?: string[];
}

/**
 * The solver's own record for one chart (estimator, tables, flop sample and so on). Kept
 * as the solver wrote it; only `closeMark` is read by the app.
 */
export type ChartProvenance = Record<string, unknown> & { closeMark?: ChartCloseMark };

/** How a solved dataset was produced. Absent on placeholder data. */
export interface RangeProvenance {
  engine: string;
  engineCommit: string;
  params: Record<string, unknown>;
  iterations: number;
  exploitabilityPctPot: number;
  realization: 'flat' | 'calibrated';
  rake: { percentage: number; capBb: number } | null;
  solvedAt: string;
  checks: ProvenanceCheck[];
  /** The public solver fork and the commit the charts were solved with. */
  forkCommit?: string;
  forkBranch?: string;
  releaseAsset?: string;
  samplesFolder?: string;
  closeMark?: CloseMarkRule;
  engineWorktree?: Record<string, unknown>;
  rebuiltFromRaw?: Record<string, unknown>;
  /** Says where `solvedAt` comes from when the file was rebuilt from raw solver output. */
  solvedAtSource?: string;
}

export interface RangeSourceMetadata {
  status: 'dev-placeholder' | 'solved';
  label: string;
  /** Unused since schema v3; tolerated in older files. */
  clearedDate?: string | null;
  /** Required when status is 'solved'. */
  provenance?: RangeProvenance;
}

export interface PreflopChart {
  id: string;
  format: TableFormat;
  heroSeat: Seat;
  villainSeat: Seat | null;
  situation: Situation;
  /**
   * Table raise size in big blinds (2, 2.5 or 3 for release charts). The SB chart for
   * table size 2.5 records openSizeBb 2.5 and raiseLabel "Raise to 3bb". For facing-open
   * and facing-3bet charts it is the size of the opening raise being faced.
   */
  openSizeBb: number;
  raiseLabel: string;
  allinLabel?: string;
  isReusedApproximation: boolean;
  summaryNote: string;
  /** A short note on the limits of the chart, shown beside it. The same text on every solved chart. */
  limitsNote?: string;
  /** An extra line on a chart that has hands at the edge of the range needing a word. */
  namedNote?: string;
  provenance?: ChartProvenance;
  hands: Record<string, HandFrequencies>;
}

export interface PreflopDataset {
  schemaVersion: 3;
  gameType: GameType;
  format: TableFormat;
  stackBb: StackDepthBb;
  anteBb: number;
  rakeProfile: RakeProfile;
  source: RangeSourceMetadata;
  isDevPlaceholder: boolean;
  charts: PreflopChart[];
}

/** Opening raise sizes (big blinds) offered for the 6-max 100bb cash release. */
export const OPEN_SIZES_BB: readonly number[] = [2, 2.5, 3];

/** Default opening raise size (big blinds). */
export const DEFAULT_OPEN_SIZE_BB = 2.5;

/** Seats that have an opening chart in the 6-max release dataset (the BB has none). */
export const OPENING_SEATS_6MAX: readonly Exclude<Seat6Max, 'BB'>[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB'];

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

/** Seats that have an opening chart at a nine-seat table, in order of action (the BB has none). */
export const OPENING_SEATS_9MAX: readonly Exclude<Seat9Max, 'BB'>[] = [
  'UTG',
  'UTG+1',
  'UTG+2',
  'LJ',
  'HJ',
  'CO',
  'BTN',
  'SB',
];

export const EARLY_SEATS_9MAX: readonly Seat9Max[] = ['UTG', 'UTG+1', 'UTG+2'];

export const MTT_STACK_DEPTHS: readonly StackDepthBb[] = [40, 20];

export function getSeatsForFormat(format: TableFormat): readonly Seat[] {
  return format === '6max' ? SEATS_6MAX : SEATS_9MAX;
}

export function getOpeningSeatsForFormat(format: TableFormat): readonly Exclude<Seat, 'BB'>[] {
  return format === '6max' ? OPENING_SEATS_6MAX : OPENING_SEATS_9MAX;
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
