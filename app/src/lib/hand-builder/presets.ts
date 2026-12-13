import type { Street } from '@schema/hand.types';
import { formatAmount, unitWord, type DisplayUnit, type Hundredths } from '../hands';

/** What the size control needs to know about the spot. All amounts are hundredths of the hand's unit. */
export interface SizeSpot {
  kind: 'bet' | 'raise';
  street: Street;
  unit?: DisplayUnit;
  minTo: Hundredths;
  maxTo: Hundredths;
  /** The highest bet on the street now. */
  currentBet: Hundredths;
  /** Everything in the middle, bets in front of players included. */
  pot: Hundredths;
  /** What the player to act must put in to call: 0 when nothing is faced. */
  toCall: Hundredths;
  bigBlind: Hundredths;
  /** Callers before the first raise, preflop. */
  limpers: number;
  /** Raises so far on this street (the straddle and the blinds are not raises). */
  raises: number;
}

export type SizeSituation = 'open' | 'three-bet' | 'four-bet' | 'bet' | 'raise';

export interface Preset {
  /** Stable name, such as "p2.5" or "b33", used to remember the last choice. */
  key: string;
  /** What the button says: "2.5", "33%", "3x", "All-in". */
  label: string;
  /** The amount it makes, shown under the label. */
  amount: string;
  to: Hundredths;
  allIn: boolean;
  /** The accessible name. */
  name: string;
}

export function situationOf(spot: SizeSpot): SizeSituation {
  if (spot.street === 'preflop') return spot.raises === 0 ? 'open' : spot.raises === 1 ? 'three-bet' : 'four-bet';
  return spot.kind === 'bet' ? 'bet' : 'raise';
}

/** Round to a tenth of a big blind, the step of every preset. */
const tenth = (value: number): Hundredths => Math.round(value / 10) * 10;

const MULTIPLES: Readonly<Record<SizeSituation, readonly number[]>> = {
  open: [],
  'three-bet': [3, 3.5, 4, 5],
  'four-bet': [2.2, 2.5],
  bet: [],
  raise: [2.5, 3, 4],
};
const OPEN_SIZES = [2, 2.5, 3, 4];
const POT_SHARES = [25, 33, 50, 75, 100, 150];

function make(spot: SizeSpot, key: string, label: string, wanted: Hundredths, say: string): Preset {
  const unit: DisplayUnit = spot.unit ?? 'bb';
  const to = Math.max(spot.minTo, Math.min(wanted, spot.maxTo));
  const allIn = to === spot.maxTo;
  const amount = formatAmount(to, unit, 'short');
  const spokenAmount = unit === 'usd' ? amount : `${amount} ${unitWord(unit)}`;
  return { key, label, amount, to, allIn, name: `${say}, ${spokenAmount}${allIn ? ', all-in' : ''}` };
}

/** The preset sizes for a spot, in a fixed order, without repeats. */
export function presetsFor(spot: SizeSpot): Preset[] {
  const unit: DisplayUnit = spot.unit ?? 'bb';
  const situation = situationOf(spot);
  const list: Preset[] = [];
  if (situation === 'open') {
    // With a straddle the sizes are counted in straddles: in big blinds they would all fall under the minimum.
    const straddled = spot.currentBet > spot.bigBlind;
    const baseUnit = straddled ? spot.currentBet : spot.bigBlind;
    const limpers = spot.limpers > 0 ? ` plus ${spot.limpers} for ${spot.limpers === 1 ? 'the limper' : 'the limpers'}` : '';
    for (const size of OPEN_SIZES) {
      const wanted = (size + spot.limpers) * baseUnit;
      const say = straddled ? `${size} times the straddle${limpers}` : `Raise to ${size}${limpers}`;
      list.push(make(spot, `p${size}`, formatAmount(tenth(wanted), unit, 'short'), wanted, say));
    }
  } else if (situation === 'bet') {
    for (const share of POT_SHARES) list.push(make(spot, `b${share}`, `${share}%`, tenth((spot.pot * share) / 100), `${share}% of the pot`));
  } else {
    for (const times of MULTIPLES[situation]) {
      list.push(make(spot, `x${times}`, `${times}x`, tenth(spot.currentBet * times), `${times} times the bet`));
    }
    if (situation !== 'three-bet') list.push(make(spot, 'allin', 'All-in', spot.maxTo, 'All-in'));
  }
  const seen = new Set<number>();
  return list.filter((preset) => (seen.has(preset.to) ? false : (seen.add(preset.to), true)));
}

/** Reads a typed amount ("2.5", "2,5", "$25"): at most two decimals, more than zero. Null when it is not one. */
export function parseAmount(text: string): Hundredths | null {
  const trimmed = text.trim().replace(/^\$/, '');
  const clean = /^\d+,\d{1,2}$/.test(trimmed) ? trimmed.replace(',', '.') : trimmed.replace(/,/g, '');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean)) return null;
  const hundredths = Math.round(Number(clean) * 100);
  return hundredths > 0 ? hundredths : null;
}

export type AmountCheck = { ok: true; to: Hundredths; allIn: boolean } | { ok: false; message: string };

/** Checks a typed amount against the minimum and the stack. Over the stack becomes all-in. */
export function checkAmount(spot: SizeSpot, hundredths: Hundredths | null): AmountCheck {
  const unit: DisplayUnit = spot.unit ?? 'bb';
  const verb = spot.kind === 'bet' ? 'bet' : 'raise';
  if (hundredths === null) return { ok: false, message: `Type an amount in ${unitWord(unit)}, with at most two decimals.` };
  if (hundredths >= spot.maxTo) return { ok: true, to: spot.maxTo, allIn: true };
  if (hundredths < spot.minTo) return { ok: false, message: `The smallest ${verb} here is ${spot.kind === 'bet' ? '' : 'to '}${formatAmount(spot.minTo, unit, 'unit')}.` };
  return { ok: true, to: hundredths, allIn: false };
}

export type AmountUnit = 'bb' | 'pct';

type PotShareSpot = Pick<SizeSpot, 'pot' | 'currentBet' | 'toCall'>;

/**
 * Reads a typed share of the pot ("66", "33.5") as a "to" amount. Facing a bet it is a pot-sized
 * raise after calling: the bet faced plus that share of the pot with the call in it, so 100 facing
 * 2 into 5.5 is a raise to 11.5. The share is rounded to a tenth of a unit. Null when it is not one.
 */
export function parsePercentOfPot(text: string, spot: PotShareSpot): Hundredths | null {
  const clean = text.trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(clean)) return null;
  const share = tenth(((spot.pot + spot.toCall) * Number(clean)) / 100);
  return share > 0 ? spot.currentBet + share : null;
}

/** The share of the pot, to a tenth of a percent, that makes `to`: the inverse of `parsePercentOfPot`. */
export function percentOfPot(spot: PotShareSpot, to: Hundredths): number {
  return Math.round(((to - spot.currentBet) / Math.max(1, spot.pot + spot.toCall)) * 1000) / 10;
}

/** A typed amount in the hand's unit or as a share of the pot, checked against the spot. */
export function checkTyped(spot: SizeSpot, text: string, unit: AmountUnit): AmountCheck {
  const displayUnit: DisplayUnit = spot.unit ?? 'bb';
  const to = unit === 'pct' ? parsePercentOfPot(text, spot) : parseAmount(text);
  if (to === null) {
    return {
      ok: false,
      message: unit === 'pct' ? 'Type a share of the pot, such as 66.' : `Type an amount in ${unitWord(displayUnit)}, with at most two decimals.`,
    };
  }
  return checkAmount(spot, to);
}

/** The size that is outlined before the player has used any: the common choice in each spot. */
export const DEFAULT_PRESETS: Readonly<Record<SizeSituation, string>> = { open: 'p2.5', 'three-bet': 'x3', 'four-bet': 'x2.2', bet: 'b33', raise: 'x3' };
