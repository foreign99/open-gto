import type { Seat6Max } from '@schema/preflop.types';

export interface ExplainHandInput {
  seat: Seat6Max;
  /** Canonical hand label such as "KTs", "AA" or "72o". */
  hand: string;
  /** How often the solver raises this hand from this seat, 0 to 100. */
  raisePct: number;
  /** Table raise size in big blinds (2, 2.5 or 3). */
  openSizeBb: number;
}

/**
 * One short paragraph (60 to 90 words in the final version) saying why this seat opens as
 * wide or as narrow as it does. Plain text, no markup, no dashes used as punctuation.
 * Never throws; deterministic. Task B12 replaces the text.
 */
export function explainSeat(seat: Seat6Max): string {
  return `${seat} has its own opening chart. A longer explanation of this seat is coming.`;
}

/**
 * One sentence about a single hand from a single seat, built from the arguments only (no
 * randomness, no network). Must work for all 169 hands and the five opening seats. Task B12
 * replaces the text.
 */
export function explainHand(input: ExplainHandInput): string {
  const { seat, hand, raisePct, openSizeBb } = input;
  const rounded = Math.round(raisePct);
  return `${hand} is raised about ${rounded}% of the time from ${seat} when opening to ${openSizeBb}bb.`;
}
