// Plain-word grouping and comparison of flops, from the cards only. Used by the solved-flops
// list on Explore and by the closest-flop notice. Nothing here reads strategy data.
import { flopCards } from './flops';

const rankOf = (card: number) => card >> 2;
const suitOf = (card: number) => card & 3;

const ACE = 12;
const KING = 11;
const TEN = 8;

export type Texture = 'ace-high' | 'king-high' | 'queen-or-lower' | 'low-connected' | 'paired' | 'monotone';

/** Display order of the groups, and their headings. */
export const TEXTURES: readonly { id: Texture; title: string }[] = [
  { id: 'ace-high', title: 'Ace high' },
  { id: 'king-high', title: 'King high' },
  { id: 'queen-or-lower', title: 'Queen high or lower' },
  { id: 'low-connected', title: 'Low and connected' },
  { id: 'paired', title: 'Paired' },
  { id: 'monotone', title: 'Three of one suit' },
];

const sortedRanks = (cards: readonly number[]) => cards.map(rankOf).sort((a, b) => b - a);
const suitCount = (cards: readonly number[]) => new Set(cards.map(suitOf)).size;
const isPaired = (cards: readonly number[]) => new Set(cards.map(rankOf)).size < cards.length;

/** The one group a flop belongs to. Checked in this order: paired, one suit, ace, king, low and connected. */
export function flopTexture(cards: readonly number[]): Texture {
  if (isPaired(cards)) return 'paired';
  if (suitCount(cards) === 1) return 'monotone';
  const [high, , low] = sortedRanks(cards);
  if (high === ACE) return 'ace-high';
  if (high === KING) return 'king-high';
  if (high <= TEN && high - low <= 4) return 'low-connected';
  return 'queen-or-lower';
}

export interface FlopGroup {
  id: Texture;
  title: string;
  flops: string[];
}

/** High card first, then the other two, then the name: the order a player scans a list in. */
function byStrength(a: string, b: string): number {
  const ra = sortedRanks(flopCards(a));
  const rb = sortedRanks(flopCards(b));
  return rb[0] - ra[0] || rb[1] - ra[1] || rb[2] - ra[2] || a.localeCompare(b);
}

/** Flop names in groups by texture. Each flop appears once; empty groups are left out. */
export function groupFlops(flops: readonly string[]): FlopGroup[] {
  const byId = new Map<Texture, string[]>();
  for (const name of flops) {
    const id = flopTexture(flopCards(name));
    byId.set(id, [...(byId.get(id) ?? []), name]);
  }
  return TEXTURES.filter((t) => byId.has(t.id)).map((t) => ({
    id: t.id,
    title: t.title,
    flops: byId.get(t.id)!.sort(byStrength),
  }));
}

export type NoticeLevel = 'none' | 'mild' | 'strong';
export type Difference = 'high-card' | 'shown-paired' | 'picked-paired' | 'suits';

export interface FlopComparison {
  level: NoticeLevel;
  differences: Difference[];
}

/**
 * How far the flop on screen is from the one asked for. `strong`: a different highest card,
 * paired against unpaired, or a different number of suits. `mild`: the same on those three but
 * other ranks differ. `none`: the same ranks.
 */
export function compareFlops(picked: readonly number[], shown: readonly number[]): FlopComparison {
  const differences: Difference[] = [];
  if (sortedRanks(picked)[0] !== sortedRanks(shown)[0]) differences.push('high-card');
  const pickedPaired = isPaired(picked);
  const shownPaired = isPaired(shown);
  if (shownPaired && !pickedPaired) differences.push('shown-paired');
  if (pickedPaired && !shownPaired) differences.push('picked-paired');
  if (suitCount(picked) !== suitCount(shown)) differences.push('suits');
  if (differences.length > 0) return { level: 'strong', differences };
  const same = sortedRanks(picked).join() === sortedRanks(shown).join();
  return { level: same ? 'none' : 'mild', differences };
}

const CLAUSE: Record<Difference, string> = {
  'high-card': 'it has a different high card',
  'shown-paired': 'it is paired and yours is not',
  'picked-paired': 'yours is paired and it is not',
  suits: 'it has a different number of suits',
};

/** The second sentence of a strong notice, in plain words. */
export function strongNoticeText(differences: readonly Difference[]): string {
  const clauses = differences.map((d) => CLAUSE[d]);
  const body = clauses.length === 1 ? clauses[0] : clauses.join(', and ');
  return `${body.charAt(0).toUpperCase()}${body.slice(1)}. Treat it as a rough guide.`;
}

const RANK_CHARS = '23456789tjqka';

/**
 * Whether a flop fits what the player typed in the filter: part of a group heading ("king",
 * "paired"), or ranks such as "k9" or "kk" (suit letters are ignored).
 */
export function flopMatchesFilter(flop: string, groupTitle: string, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === '') return true;
  if (groupTitle.toLowerCase().includes(q)) return true;
  const typed = q.replace(/10/g, 't').replace(/[\s,cdhs\u2660\u2665\u2666\u2663]/g, '');
  if (typed === '' || [...typed].some((ch) => !RANK_CHARS.includes(ch))) return false;
  const have = flopCards(flop).map((c) => RANK_CHARS[rankOf(c)]);
  for (const ch of typed) {
    const at = have.indexOf(ch);
    if (at < 0) return false;
    have.splice(at, 1);
  }
  return true;
}
