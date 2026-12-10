import type { CardFace, Suit } from '../drill';

const SYMBOLS: Readonly<Record<string, string>> = { s: '♠', h: '♥', d: '♦', c: '♣' };

/** "Ah" as a card face for the playing card component. */
export function faceOf(card: string): CardFace {
  return { rank: card[0], suit: card[1] as Suit };
}

/** "A♥" for "Ah". */
export function cardLabel(card: string): string {
  return `${card[0]}${SYMBOLS[card[1]] ?? card[1]}`;
}

/** "A♥ K♦" for ["Ah", "Kd"]. */
export function cardsLabel(cards: readonly string[]): string {
  return cards.map(cardLabel).join(' ');
}

const RANK_ORDER = 'AKQJT98765432';
export const PICKER_RANKS: readonly string[] = [...RANK_ORDER];
export const PICKER_SUITS: readonly string[] = ['s', 'h', 'd', 'c'];

/** The 52 cards in picker order: spades, hearts, diamonds, clubs, ace down to two. */
export const PICKER_CARDS: readonly string[] = PICKER_SUITS.flatMap((suit) => PICKER_RANKS.map((rank) => `${rank}${suit}`));

/** Reads typed rank and suit characters ("a", "h") as a card, or null. */
export function cardFromKeys(rank: string, suit: string): string | null {
  const r = rank.toUpperCase() === '1' ? 'T' : rank.toUpperCase();
  const s = suit.toLowerCase();
  return RANK_ORDER.includes(r) && PICKER_SUITS.includes(s) ? `${r}${s}` : null;
}
