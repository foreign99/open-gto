/**
 * Money in the hand engine is a whole number of hundredths of the hand's unit: a hundredth
 * of a big blind in a big blind hand, a hundredth of a chip in a chips hand. The record
 * allows two decimals, so every amount converts exactly and sums never drift. Maximum
 * record amount 10^9 is 10^11 hundredths, far below 2^53.
 */

/** Whole hundredths of the hand's unit. */
export type Hundredths = number;

const PER_UNIT = 100;

/** True for a finite number from 0 to `max` with at most two decimals. */
export function isRecordAmount(value: unknown, max: number): value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  if (value < 0 || value > max) return false;
  return Number(value.toFixed(2)) === value;
}

/** Record amount (two decimals) to hundredths. */
export function toHundredths(amount: number): Hundredths {
  return Math.round(amount * PER_UNIT);
}

/** Hundredths to a record amount. The result always passes `isRecordAmount`. */
export function fromHundredths(value: Hundredths): number {
  return value / PER_UNIT;
}

/** Plain text for an amount in hundredths: 250 is "2.5", 1110 is "11.1", -50 is "-0.5". */
export function formatHundredths(value: Hundredths): string {
  return String(fromHundredths(value));
}
