// Flop matching for the solved library. Same rule as the tool that chose the library flops
// (cfr-library tools/library-flops.js, plan section 2.3), so a neighbour here is the neighbour the
// flop selection measured:
//   - flops that differ only by a suit relabelling are the same flop;
//   - otherwise a library flop can stand in only with the same suit pattern and pairing, at
//     distance 3|dh| + 2|dm| + |dl| + 2|dw| in rank steps (h, m, l the ranks high to low, w the
//     number of five-rank windows, ace high and low, holding at least two of the ranks);
//   - the nearest wins, ties go to the higher-ranked flop.
import { cardFromString } from '@schema/postflop-chunk';

const RANKS = '23456789TJQKA';
const SUITS = 'cdhs';

/** All 24 relabellings of the four suits. */
const PERMS: readonly (readonly number[])[] = (() => {
  const out: number[][] = [];
  const walk = (picked: number[], rest: number[]) => {
    if (rest.length === 0) out.push(picked);
    rest.forEach((s, i) => walk([...picked, s], rest.filter((_, j) => j !== i)));
  };
  walk([], [0, 1, 2, 3]);
  return out;
})();

const rankOf = (card: number) => card >> 2;
const suitOf = (card: number) => card & 3;

/** Class name of a flop under suit swaps: the smallest name over all 24 relabellings. */
export function canonicalFlop(cards: readonly number[]): string {
  let best: string | null = null;
  for (const p of PERMS) {
    const key = cards
      .map((c) => [rankOf(c), p[suitOf(c)]] as const)
      .sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .map(([r, s]) => RANKS[r] + SUITS[s])
      .join('');
    if (best === null || key < best) best = key;
  }
  return best!;
}

/** "Kc9d3h" as three card numbers. Throws on anything else. */
export function flopCards(name: string): number[] {
  const tokens = name.match(/.{2}/g) ?? [];
  return tokens.map(cardFromString);
}

type SuitPattern = 'mono' | 'rainbow' | 'tt-hm' | 'tt-hl' | 'tt-ml';
type Pairing = 'trips' | 'pair-top' | 'pair-low' | 'none';

export interface FlopFeatures {
  ranks: [number, number, number];
  pattern: SuitPattern;
  pairing: Pairing;
  windows: number;
}

/** Features of a canonical flop name (ranks high to low). */
export function flopFeatures(key: string): FlopFeatures {
  const r = [0, 2, 4].map((i) => RANKS.indexOf(key[i])) as [number, number, number];
  const s = [1, 3, 5].map((i) => key[i]);
  const suits = new Set(s).size;
  const pattern: SuitPattern =
    suits === 1 ? 'mono' : suits === 3 ? 'rainbow' : s[0] === s[1] ? 'tt-hm' : s[0] === s[2] ? 'tt-hl' : 'tt-ml';
  const pairing: Pairing =
    r[0] === r[2] ? 'trips' : r[0] === r[1] ? 'pair-top' : r[1] === r[2] ? 'pair-low' : 'none';
  const present = new Set(r.flatMap((x) => (x === 12 ? [12, -1] : [x])));
  let windows = 0;
  for (let lo = -1; lo <= 8; lo++) {
    let n = 0;
    for (let k = lo; k < lo + 5; k++) if (present.has(k)) n++;
    if (n >= 2) windows++;
  }
  return { ranks: r, pattern, pairing, windows };
}

/** Rank-step distance between two flops, or Infinity when one cannot stand in for the other. */
export function flopDistance(a: FlopFeatures, b: FlopFeatures): number {
  if (a.pattern !== b.pattern || a.pairing !== b.pairing) return Infinity;
  return (
    3 * Math.abs(a.ranks[0] - b.ranks[0]) +
    2 * Math.abs(a.ranks[1] - b.ranks[1]) +
    Math.abs(a.ranks[2] - b.ranks[2]) +
    2 * Math.abs(a.windows - b.windows)
  );
}

/**
 * The suit relabelling that turns `stored` into `shown` (same cards as sets), or null.
 * Result: `displayToStored[shownSuit] = storedSuit`, filled for all four suits. The identity is
 * tried first, so an exact flop keeps its own suits.
 */
export function suitMapBetween(shown: readonly number[], stored: readonly number[]): Uint8Array | null {
  const want = new Set(shown);
  for (const p of PERMS) {
    // p maps stored suit -> shown suit
    if (!stored.every((c) => want.has((rankOf(c) << 2) | p[suitOf(c)]))) continue;
    const displayToStored = new Uint8Array(4);
    p.forEach((shownSuit, storedSuit) => {
      displayToStored[shownSuit] = storedSuit;
    });
    return displayToStored;
  }
  return null;
}

export type FlopMatch =
  | { kind: 'same'; flop: string; displayToStored: Uint8Array }
  | { kind: 'nearest'; flop: string; distance: number }
  | { kind: 'none' };

/**
 * Finds the library flop to show for `shown`. `libraryFlops` are the stored flop names, in any
 * order. A flop equal up to suits comes back as `same` with the suit map; otherwise the nearest
 * under the neighbour rule.
 */
const storedKeys = new Map<string, { name: string; cards: number[]; key: string }>();

function storedFlop(name: string) {
  let hit = storedKeys.get(name);
  if (!hit) {
    const cards = flopCards(name);
    hit = { name, cards, key: canonicalFlop(cards) };
    storedKeys.set(name, hit);
  }
  return hit;
}

export function matchFlop(shown: readonly number[], libraryFlops: readonly string[]): FlopMatch {
  const key = canonicalFlop(shown);
  const entries = [...libraryFlops].sort().map(storedFlop);
  const same = entries.find((e) => e.key === key);
  if (same) return { kind: 'same', flop: same.name, displayToStored: suitMapBetween(shown, same.cards)! };

  const f = flopFeatures(key);
  let best: { name: string; d: number; g: FlopFeatures } | null = null;
  for (const e of entries) {
    const g = flopFeatures(e.key);
    const d = flopDistance(f, g);
    if (d === Infinity) continue;
    const higher =
      best !== null && (g.ranks[0] - best.g.ranks[0] || g.ranks[1] - best.g.ranks[1] || g.ranks[2] - best.g.ranks[2]) > 0;
    if (best === null || d < best.d || (d === best.d && higher)) best = { name: e.name, d, g };
  }
  return best ? { kind: 'nearest', flop: best.name, distance: best.d } : { kind: 'none' };
}

export type FlopInput = { ok: true; cards: number[] } | { ok: false; message: string };

const SYMBOL_TO_SUIT: Record<string, string> = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };

/** Reads "Ks9d3h", "K♠ 9♦ 3♥" or "ks 10d 3h" as three cards. */
export function parseFlopInput(text: string): FlopInput {
  const clean = text
    .replace(/[♠♥♦♣]/g, (s) => SYMBOL_TO_SUIT[s])
    .replace(/10/g, 'T')
    .replace(/[\s,]+/g, '');
  const tokens = clean.match(/^([2-9tjqka][cdhs]){3}$/i) ? clean.match(/.{2}/g)! : null;
  if (!tokens) return { ok: false, message: 'Use three cards, like Kh8c4d.' };
  const cards = tokens.map(cardFromString);
  if (new Set(cards).size !== 3) return { ok: false, message: 'That flop has the same card twice.' };
  return { ok: true, cards: [...cards].sort((a, b) => b - a) };
}
