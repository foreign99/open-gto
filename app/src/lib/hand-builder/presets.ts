import type { Street } from '@schema/hand.types';
import { formatHundredths, type Hundredths } from '../hands';

/** What the size control needs to know about the spot. All amounts are hundredths of a big blind. */
export interface SizeSpot {
  kind: 'bet' | 'raise';
  street: Street;
  minTo: Hundredths;
  maxTo: Hundredths;
  /** The highest bet on the street now. */
  currentBet: Hundredths;
  /** Everything in the middle, bets in front of players included. */
  pot: Hundredths;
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
  const to = Math.max(spot.minTo, Math.min(wanted, spot.maxTo));
  const allIn = to === spot.maxTo;
  const amount = formatHundredths(to);
  return { key, label, amount, to, allIn, name: `${say}, ${amount} big blinds${allIn ? ', all-in' : ''}` };
}

/** The preset sizes for a spot, in a fixed order, without repeats. */
export function presetsFor(spot: SizeSpot): Preset[] {
  const situation = situationOf(spot);
  const list: Preset[] = [];
  if (situation === 'open') {
    for (const size of OPEN_SIZES) {
      const extra = spot.limpers * spot.bigBlind;
      const say = spot.limpers > 0 ? `Raise to ${size} plus ${spot.limpers} for ${spot.limpers === 1 ? 'the limper' : 'the limpers'}` : `Raise to ${size}`;
      list.push(make(spot, `p${size}`, formatHundredths(tenth(size * spot.bigBlind + extra)), size * spot.bigBlind + extra, say));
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

/** Reads a typed amount in big blinds ("2.5", "2,5"): at most two decimals, more than zero. Null when it is not one. */
export function parseAmount(text: string): Hundredths | null {
  const clean = text.trim().replace(',', '.');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(clean)) return null;
  const hundredths = Math.round(Number(clean) * 100);
  return hundredths > 0 ? hundredths : null;
}

export type AmountCheck = { ok: true; to: Hundredths; allIn: boolean } | { ok: false; message: string };

/** Checks a typed amount against the minimum and the stack. Over the stack becomes all-in. */
export function checkAmount(spot: SizeSpot, hundredths: Hundredths | null): AmountCheck {
  const verb = spot.kind === 'bet' ? 'bet' : 'raise';
  if (hundredths === null) return { ok: false, message: 'Type an amount in big blinds, with at most two decimals.' };
  if (hundredths >= spot.maxTo) return { ok: true, to: spot.maxTo, allIn: true };
  if (hundredths < spot.minTo) return { ok: false, message: `A ${verb} must be to at least ${formatHundredths(spot.minTo)} BB.` };
  return { ok: true, to: hundredths, allIn: false };
}
