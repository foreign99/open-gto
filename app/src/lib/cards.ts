/**
 * Cards and the seven-card hand evaluator. Pure, shared by any feature that needs to
 * compare poker hands (the hand builder uses it for showdowns; equity enumeration will be
 * added to this file).
 *
 * A card is a code from 0 to 51: `rank * 4 + suit`, rank 0 = deuce up to 12 = ace, suit
 * 0 to 3 = c, d, h, s. This is the same code as `cardToString` in `@schema/postflop-chunk`.
 * Card text is two characters, rank then suit: "Ah", "Td".
 */

export const RANK_CHARS = '23456789TJQKA';
export const SUIT_CHARS = 'cdhs';
export const CARD_COUNT = 52;

const CARD_TEXT = /^[AKQJT2-9][shdc]$/;

/** True for text such as "Ah". Strict: upper-case rank, lower-case suit. */
export function isCardText(text: unknown): text is string {
  return typeof text === 'string' && CARD_TEXT.test(text);
}

/** Card code for "Ah", or null when the text is not a card. */
export function parseCard(text: unknown): number | null {
  if (!isCardText(text)) return null;
  return RANK_CHARS.indexOf(text[0]) * 4 + SUIT_CHARS.indexOf(text[1]);
}

/** Card text for a code from 0 to 51. */
export function cardText(code: number): string {
  return `${RANK_CHARS[code >> 2]}${SUIT_CHARS[code & 3]}`;
}

/** All 52 cards as text, deuce of clubs first. */
export const DECK: readonly string[] = Array.from({ length: CARD_COUNT }, (_, code) => cardText(code));

/** Hand classes, weakest first. */
export const HAND_CLASSES = [
  'high card',
  'pair',
  'two pair',
  'three of a kind',
  'straight',
  'flush',
  'full house',
  'four of a kind',
  'straight flush',
] as const;

const BASE = 13;
const DIGITS = 5;
const CLASS_STEP = BASE ** DIGITS;
const ACE = 12;

/** Packs a class and up to five tie-break ranks (most important first) into one number. */
function pack(handClass: number, ranks: readonly number[]): number {
  let score = 0;
  for (let i = 0; i < DIGITS; i++) score = score * BASE + (ranks[i] ?? 0);
  return handClass * CLASS_STEP + score;
}

/** Highest rank of a straight in a 13-bit rank mask, or -1. The wheel (A 2 3 4 5) has high card 5. */
function straightHigh(mask: number): number {
  const withLowAce = (mask << 1) | (mask >> ACE);
  for (let top = 13; top >= 4; top--) {
    if (((withLowAce >> (top - 4)) & 31) === 31) return top - 1;
  }
  return -1;
}

/** The highest `count` ranks in the mask that are not in `skip`, best first. */
function topRanks(mask: number, count: number, skip = 0): number[] {
  const out: number[] = [];
  for (let rank = ACE; rank >= 0 && out.length < count; rank--) {
    const bit = 1 << rank;
    if (mask & bit && !(skip & bit)) out.push(rank);
  }
  return out;
}

interface Tally {
  rankCount: number[];
  suitCount: number[];
  suitMask: number[];
  mask: number;
}

function tally(cards: readonly number[]): Tally {
  const rankCount = new Array<number>(13).fill(0);
  const suitCount = [0, 0, 0, 0];
  const suitMask = [0, 0, 0, 0];
  let mask = 0;
  for (const card of cards) {
    const rank = card >> 2;
    const suit = card & 3;
    rankCount[rank]++;
    suitCount[suit]++;
    suitMask[suit] |= 1 << rank;
    mask |= 1 << rank;
  }
  return { rankCount, suitCount, suitMask, mask };
}

/** Ranks that occur exactly `n` times (or `n` or more when `atLeast`), best first. */
function ranksWithCount(rankCount: readonly number[], n: number, atLeast = false): number[] {
  const out: number[] = [];
  for (let rank = ACE; rank >= 0; rank--) {
    if (atLeast ? rankCount[rank] >= n : rankCount[rank] === n) out.push(rank);
  }
  return out;
}

function maskOf(ranks: readonly number[]): number {
  return ranks.reduce((mask, rank) => mask | (1 << rank), 0);
}

function flushScore({ suitCount, suitMask }: Tally): number | null {
  const suit = suitCount.findIndex((count) => count >= 5);
  if (suit < 0) return null;
  const high = straightHigh(suitMask[suit]);
  if (high >= 0) return pack(8, [high]);
  return pack(5, topRanks(suitMask[suit], 5));
}

function pairedScore({ rankCount, mask }: Tally): number | null {
  const quads = ranksWithCount(rankCount, 4);
  const trips = ranksWithCount(rankCount, 3);
  const pairs = ranksWithCount(rankCount, 2);
  if (quads.length) return pack(7, [quads[0], ...topRanks(mask, 1, maskOf(quads))]);
  if (trips.length && (trips.length > 1 || pairs.length)) {
    return pack(6, [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)]);
  }
  return null;
}

function unpairedScore({ rankCount, mask }: Tally): number {
  const trips = ranksWithCount(rankCount, 3);
  const pairs = ranksWithCount(rankCount, 2);
  const straight = straightHigh(mask);
  if (straight >= 0) return pack(4, [straight]);
  if (trips.length) return pack(3, [trips[0], ...topRanks(mask, 2, maskOf(trips))]);
  if (pairs.length >= 2) {
    const top = pairs.slice(0, 2);
    return pack(2, [...top, ...topRanks(mask, 1, maskOf(top))]);
  }
  if (pairs.length) return pack(1, [pairs[0], ...topRanks(mask, 3, maskOf(pairs))]);
  return pack(0, topRanks(mask, 5));
}

/**
 * Score of the best five-card hand among 5 to 7 distinct card codes. Higher beats lower;
 * equal scores tie (including boards that play). Throws RangeError for any other count.
 * The score is an opaque number: compare it, or decode it with `handClassOf`.
 */
export function evaluate(cards: readonly number[]): number {
  if (cards.length < 5 || cards.length > 7) throw new RangeError('evaluate needs 5 to 7 cards');
  const counts = tally(cards);
  const flush = flushScore(counts);
  if (flush !== null && flush >= 8 * CLASS_STEP) return flush;
  const paired = pairedScore(counts);
  if (paired !== null) return paired;
  if (flush !== null) return flush;
  return unpairedScore(counts);
}

/** `evaluate` for card text. Returns null when any card is not valid text. */
export function evaluateText(cards: readonly string[]): number | null {
  const codes = cards.map(parseCard);
  if (codes.some((code) => code === null)) return null;
  return evaluate(codes as number[]);
}

/** Class of a score, 0 (high card) to 8 (straight flush). */
export function handClassOf(score: number): number {
  return Math.floor(score / CLASS_STEP);
}

function tieBreaks(score: number): number[] {
  const out: number[] = [];
  let rest = score % CLASS_STEP;
  for (let i = 0; i < DIGITS; i++) {
    out.unshift(rest % BASE);
    rest = Math.floor(rest / BASE);
  }
  return out;
}

const RANK_SINGULAR = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const RANK_PLURAL = ['twos', 'threes', 'fours', 'fives', 'sixes', 'sevens', 'eights', 'nines', 'tens', 'jacks', 'queens', 'kings', 'aces'];

/** The hand in words, for example "two pair, kings and sevens" or "straight, five high". */
export function describeScore(score: number): string {
  const [a, b] = tieBreaks(score);
  switch (handClassOf(score)) {
    case 0:
      return `${RANK_SINGULAR[a]} high`;
    case 1:
      return `pair of ${RANK_PLURAL[a]}`;
    case 2:
      return `two pair, ${RANK_PLURAL[a]} and ${RANK_PLURAL[b]}`;
    case 3:
      return `three of a kind, ${RANK_PLURAL[a]}`;
    case 4:
      return `straight, ${RANK_SINGULAR[a]} high`;
    case 5:
      return `flush, ${RANK_SINGULAR[a]} high`;
    case 6:
      return `full house, ${RANK_PLURAL[a]} full of ${RANK_PLURAL[b]}`;
    case 7:
      return `four of a kind, ${RANK_PLURAL[a]}`;
    default:
      return `straight flush, ${RANK_SINGULAR[a]} high`;
  }
}
