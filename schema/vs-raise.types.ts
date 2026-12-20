/**
 * Charts for decisions after someone has raised: facing an open, the opener facing a
 * three-bet, and the three-bettor facing an all-in four-bet. They come from the same solve as
 * the opening charts but live in their own files, so the opening chart format stays as it is.
 *
 * Two files make up the set: the chart data (`VsRaiseDataset`, written only by the converter)
 * and the chart status (`VsRaiseStatusFile`, edited by hand). The status file holds the note
 * texts and the ready flag of every chart, so a note or a hold-back changes without code.
 *
 * `vs-raise.schema.json` and `vs-raise-status.schema.json` describe the same shapes;
 * `validate-vs-raise.ts` checks them.
 */
import type { GameType, RakeProfile, Seat, Situation, StackDepthBb, TableFormat } from './preflop.types.ts';

/**
 * The decision a chart shows. facing-open and facing-3bet share the opening names. The other three:
 * facing-4bet: the three-bettor faces the sized four-bet (fold, call, all-in);
 * facing-4bet-allin: the three-bettor faces an all-in four-bet (fold, call);
 * facing-5bet-allin: the opener who made the sized four-bet faces an all-in (fold, call).
 */
export type VsRaiseSituation = Extract<Situation, 'facing-open' | 'facing-3bet'> | 'facing-4bet' | 'facing-4bet-allin' | 'facing-5bet-allin';

export const VS_RAISE_SITUATIONS: readonly VsRaiseSituation[] = ['facing-open', 'facing-3bet', 'facing-4bet', 'facing-4bet-allin', 'facing-5bet-allin'];

/** The actions a chart can offer, in the order they are shown. Facing the all-in only fold and call. */
export type VsRaiseAction = 'fold' | 'call' | 'raise' | 'allin';

export const VS_RAISE_ACTIONS: readonly VsRaiseAction[] = ['fold', 'call', 'raise', 'allin'];

/** Below this hero-range weight a hand counts as not in the hero's range at the decision. */
export const VS_RAISE_MIN_WEIGHT = 0.05;

/** Best action minus second-best action under this many big blinds is a close decision. */
export const VS_RAISE_CLOSE_THRESHOLD_BB = 0.05;

/** Amounts at the decision, in big blinds. Null where the step did not happen. */
export interface VsRaiseSizes {
  /** The seat that raised first. The villain facing an open or an all-in, the hero facing a three-bet. */
  openerSeat: Seat;
  /** What the opener raised to: 2.5, or 3 from the small blind. */
  openToBb: number;
  threeBetToBb: number | null;
  fourBetToBb: number | null;
  /** True when the four-bet is all-in. Null when there is no four-bet yet. */
  fourBetIsAllin: boolean | null;
  /** The bet the hero faces now. */
  facingToBb: number;
  /** Chips the hero already has in. */
  heroInvestedBb: number;
  /** `facingToBb - heroInvestedBb`. */
  toCallBb: number;
  /** Chips in the middle at the decision, blinds included. */
  potBb: number;
  stackBb: number;
  /** What the hero's raise would be to. Null when the hero cannot raise. */
  raiseToBb: number | null;
  /** What the hero's all-in would be to. Null when the hero cannot go all-in. */
  allinToBb: number | null;
}

/** A share of each action, 0 to 100. Only the chart's own actions appear. */
export type VsRaiseFrequencies = Partial<Record<VsRaiseAction, number>>;

/**
 * One hand class at the decision. A class the solver did not store (`inRange` false) has null
 * frequencies and values and weight 0. A stored class can still have a tiny weight: the app
 * treats weight under VS_RAISE_MIN_WEIGHT as not in range.
 */
export interface VsRaiseCell {
  inRange: boolean;
  /** How often the hero reaches this decision with this class, 0 to 1. Always 1 facing an open. */
  heroWeight: number;
  fold: number | null;
  call: number | null;
  raise?: number | null;
  allin?: number | null;
  /** Big blinds per hand from this decision on, after rake, for each action (fold is 0). */
  ev: VsRaiseFrequencies | null;
  /** Best action value minus second-best, never negative. Null when not stored. */
  gapBb: number | null;
  best: VsRaiseAction | null;
  /** True when `gapBb` is under the close threshold. */
  close: boolean;
  /**
   * The same values as `ev`, rounded to 0.01. Optional: added by the r03 export, null when the
   * class is not in range. Not shown in the app yet.
   */
  evBb?: Partial<Record<VsRaiseAction, number | null>> | null;
}

export interface VsRaiseChart {
  /** `cash-100bb-6max-<hero>-vs-<villain>-<situation>-<open size>`. Stable: the converter checks it. */
  id: string;
  format: TableFormat;
  heroSeat: Seat;
  villainSeat: Seat;
  situation: VsRaiseSituation;
  /** The table open size (2.5). The small blind opens to 3; see `sizes.openToBb`. */
  openSizeBb: number;
  sizes: VsRaiseSizes;
  actions: VsRaiseAction[];
  callLabel: string;
  /** Present when the chart offers a raise, for example "Three-bet to 7.5bb". */
  raiseLabel?: string;
  /** Present when the chart offers an all-in, for example "All-in 100bb". */
  allinLabel?: string;
  summaryNote: string;
  reach: { shareOfDeals: number; percentOfDeals: number; meaning: string };
  /** Combos the hero holds here (each class's combos times its weight). */
  heroRange: { combos: number; pctOf1326: number; classesStored: number };
  /** Percent of the hero's range (combos times weight) that takes each action. */
  totals: VsRaiseFrequencies;
  closeHandClasses: number;
  engineNode: string;
  hands: Record<string, VsRaiseCell>;
}

/** Where the chart data came from. Copied from the solver export plus the export file's hash. */
export interface VsRaiseProvenance extends Record<string, unknown> {
  engine: string;
  engineCommit: string;
  iterations: number;
  exploitabilityPctPot: number;
  dampedTable: { version: string } & Record<string, unknown>;
  closeMark: { thresholdBb: number; rule?: string };
  /** The export file the converter read. */
  exportFile: { name: string; sha256: string; exportVersion: string };
}

export interface VsRaiseDataset {
  schemaVersion: 1;
  kind: 'vs-raise';
  gameType: GameType;
  format: TableFormat;
  stackBb: StackDepthBb;
  anteBb: number;
  /** The table open size every chart of the file assumes. */
  openSizeBb: number;
  rakeProfile: RakeProfile;
  source: { status: 'solved'; label: string; provenance: VsRaiseProvenance };
  charts: VsRaiseChart[];
}

/** One chart's editorial status. */
export interface VsRaiseChartStatus {
  /** False keeps the chart out of every list, address and drill. */
  ready: boolean;
  /** Keys into `noteTexts`, in the order they are shown. */
  notes: string[];
  /** For a held chart: the key into `noteTexts` that says in one or two plain sentences why it is held. */
  heldNote?: string;
  /** A ready chart the owner wants shown with the In review mark. Never on a held chart. */
  reviewMark?: 'in-review';
}

/** The hand-edited file next to the chart data. Changing it needs no code change. */
export interface VsRaiseStatusFile {
  statusVersion: 1;
  /** The chart data file this status belongs to. */
  dataFile: string;
  /** Free text on where the notes stand, for example "draft for the owner". Not shown in the app. */
  reviewState: string;
  noteTexts: Record<string, string>;
  charts: Record<string, VsRaiseChartStatus>;
}
