/**
 * Types for "Common spots" (content/spots/common-spots.json, schema `common-spots-content-v1`).
 * `validate-spots.ts` checks a parsed file against these. The file is written and reviewed
 * outside the app; the app only checks it and shows it. Frequencies are 0 to 1, amounts are in
 * big blinds. Fields the app never shows (sources, provenance, notes) are left out of the types.
 */

export const SPOTS_SCHEMA = 'common-spots-content-v1';

/** Spot, group and variation ids: lower case words joined by hyphens. */
export const SPOT_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_SPOT_ID_LENGTH = 60;

export function isSpotIdSyntax(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_SPOT_ID_LENGTH && SPOT_ID_PATTERN.test(value);
}

export const SPOT_VERDICTS = ['publish', 'publish-with-caveat'] as const;
export type SpotVerdict = (typeof SPOT_VERDICTS)[number];

export const SPOT_STREETS = ['flop', 'turn'] as const;
export type SpotStreet = (typeof SPOT_STREETS)[number];

export const OPTION_TYPES = ['fold', 'check', 'call', 'bet', 'raise', 'allin'] as const;
export type OptionType = (typeof OPTION_TYPES)[number];

/** A solve's action label such as "Bet 1.82" or "Allin 95.68", mapped to its frequency. */
export type ActionFrequencies = Readonly<Record<string, number>>;

export interface SpotOption {
  /** What the button says. */
  label: string;
  /** The solve's own label for the action; the key in the frequency tables. */
  action: string;
  type: OptionType;
  amountBb: number;
  pctPot: number | null;
}

export interface SpotQuestion {
  ask: string;
  options: readonly SpotOption[];
}

export interface SpotMatchup {
  heroSeat: string;
  villainSeat: string;
  text: string;
}

export interface SpotAnswer {
  freq: { main: ActionFrequencies; sensA: ActionFrequencies };
  evBb: { main: Readonly<Record<string, number>>; sensA: Readonly<Record<string, number>> };
  mostFrequent: string;
  mostFrequentSensA: string;
  secondByFrequency: string;
  /** Value of the most frequent action minus the value of the second, main run, in big blinds. */
  valueGapBb: number;
  smallValueGap: boolean;
  closeness: 'clear' | 'close';
  [key: string]: unknown;
}

export interface OtherHand {
  hand: string;
  freq: ActionFrequencies;
  clause: string;
}

/** The cards and numbers of one node: the spot itself, or a variation of it. */
export interface SpotNode {
  matchup: SpotMatchup;
  /** Two cards such as "Ah", "Kh". */
  hero: readonly string[];
  board: readonly string[];
  street: SpotStreet;
  potBb: number;
  toCallBb: number;
  stacksBb: Readonly<Record<string, number>>;
  question: SpotQuestion;
  answer: SpotAnswer;
  otherHands: readonly OtherHand[];
  caveat: string | null;
  [key: string]: unknown;
}

export interface SpotVariation extends SpotNode {
  kind: 'variation';
  variation: string;
  label: string;
  published: true;
  /** The contrast sentence. */
  text: string;
  /** A variation may restate the line so far; otherwise the spot's line is used. */
  line?: readonly string[];
}

/** A contrast that points at another row. `published: false` marks a row held back as a question. */
export interface SpotRelatedRow {
  kind: 'related-row';
  spotId: string;
  variation: string;
  label: string;
  published: boolean;
  text: string;
  /** Present on a held row: the cards its sentence talks about. */
  board?: readonly string[];
  hero?: readonly string[];
  [key: string]: unknown;
}

export type SpotChange = SpotVariation | SpotRelatedRow;

export interface Spot extends SpotNode {
  id: string;
  planSpot: number;
  order: number;
  group: string;
  verdict: SpotVerdict;
  title: string;
  setup: string;
  line: readonly string[];
  explanation: { text: string; words: number };
  whatChangesIt: readonly SpotChange[];
}

export interface SpotGroup {
  id: string;
  title: string;
  spots: readonly string[];
}

export interface CommonSpotsContent {
  schema: typeof SPOTS_SCHEMA;
  generalNote: string;
  closenessRule: string;
  groups: readonly SpotGroup[];
  held: readonly { spotId: string; variation: string; reason: string }[];
  spots: readonly Spot[];
}

/** A solve plays an action "also" when it uses it at least this often. */
export const ALSO_PLAYED_MIN = 0.25;
