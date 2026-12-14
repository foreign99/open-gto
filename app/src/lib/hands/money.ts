/**
 * Money in the hand engine is a whole number of hundredths of the hand's unit: a hundredth
 * of a big blind in a big blind hand, a hundredth of a chip in a chips hand. The record
 * allows two decimals, so every amount converts exactly and sums never drift. Maximum
 * record amount 10^9 is 10^11 hundredths, far below 2^53.
 */
import { HAND_LIMITS, type HandGame } from '@schema/hand.types';

/** Whole hundredths of the hand's unit. */
export type Hundredths = number;

/** Display unit for the UI: big blinds, chips, or US dollars (stored as chips + currency 'USD'). */
export type DisplayUnit = 'bb' | 'chips' | 'usd';

export const DISPLAY_UNITS: readonly DisplayUnit[] = ['bb', 'chips', 'usd'];
export const MAX_STACK_BB = 1_000_000;

const PER_UNIT = 100;

export function displayUnitOf(game: Pick<HandGame, 'unit' | 'currency'>): DisplayUnit {
  if (game.unit === 'bb') return 'bb';
  return game.currency === 'USD' ? 'usd' : 'chips';
}

export function round2(value: number): number {
  return Math.round(value * PER_UNIT) / PER_UNIT;
}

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

/**
 * Parses a typed positive amount ("99.5", "99,5", "20,000", "1,250.50", "$25").
 * A comma followed by one or two digits at the end is a decimal point; valid thousands
 * separators are removed. Rejects malformed comma groups such as "1,2,3".
 */
export function parsePositiveAmount(text: string): number | null {
  const trimmed = text.trim().replace(/^\$/, '');
  let clean: string;
  if (/^\d+,\d{1,2}$/.test(trimmed)) {
    clean = trimmed.replace(',', '.');
  } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(trimmed)) {
    clean = trimmed.replace(/,/g, '');
  } else if (/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
    clean = trimmed;
  } else {
    return null;
  }
  const value = Number(clean);
  if (!Number.isFinite(value) || value <= 0 || value > HAND_LIMITS.maxAmount || round2(value) !== value) return null;
  return value;
}

function commaNumber(amount: number, minDecimals = 0): string {
  const abs = Math.abs(amount);
  if (minDecimals > 0) {
    return abs.toLocaleString('en-US', { minimumFractionDigits: minDecimals, maximumFractionDigits: 2 });
  }
  return abs >= 1000 ? Number(abs.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(abs);
}

/**
 * Formats an amount in hundredths for the given display unit.
 * - `short`: "99.5", "20,000", "$430", "$2.50" (used on seats, bets, action log, presets).
 * - `unit`: "99.5 BB", "20,000 chips", "$430", "$2.50" (used on pot, results, ranges, summaries).
 */
export function formatAmount(value: Hundredths, unit: DisplayUnit, style: 'short' | 'unit' = 'unit'): string {
  const amount = fromHundredths(value);
  const sign = amount < 0 ? '-' : '';
  if (unit === 'usd') {
    const hasCents = Math.abs(value) % PER_UNIT !== 0;
    return `${sign}$${commaNumber(amount, hasCents ? 2 : 0)}`;
  }
  const digits = commaNumber(amount);
  if (unit === 'chips') return style === 'unit' ? `${sign}${digits} chips` : `${sign}${digits}`;
  return style === 'unit' ? `${sign}${formatHundredths(Math.abs(value))} BB` : `${sign}${formatHundredths(Math.abs(value))}`;
}

export function unitWord(unit: DisplayUnit): string {
  return unit === 'usd' ? 'dollars' : unit === 'chips' ? 'chips' : 'big blinds';
}

export function unitShort(unit: DisplayUnit): string {
  return unit === 'usd' ? '$' : unit === 'chips' ? 'Chips' : 'BB';
}

/** Big blind equivalent of a chip or dollar amount: "$430" with a $2 big blind is "215 BB". */
export function bbEquivalent(amount: number, bigBlind: number): string {
  if (!(bigBlind > 0) || !Number.isFinite(amount)) return '';
  const bbs = round2(amount / bigBlind);
  return `${commaNumber(bbs)} BB`;
}
