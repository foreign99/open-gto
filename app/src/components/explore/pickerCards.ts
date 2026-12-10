import { cardToDisplay } from '@schema/postflop-chunk';
import type { Suit } from '../../lib/drill';
import { cardName } from '../drill/PlayingCard';

const SYMBOL_SUIT: Record<string, Suit> = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };
const SUIT_INDEX: Record<Suit, number> = { c: 0, d: 1, h: 2, s: 3 };

/** Spades, hearts, diamonds, clubs: the order the grid lists suits in. */
export const GRID_SUITS: readonly Suit[] = ['s', 'h', 'd', 'c'];
/** Ace down to two, as rank numbers (two is 0). */
export const GRID_RANKS: readonly number[] = Array.from({ length: 13 }, (_, i) => 12 - i);

export const cardOf = (rank: number, suit: Suit): number => rank * 4 + SUIT_INDEX[suit];

export interface CardParts {
  rank: string;
  symbol: string;
  suit: Suit;
}

/** What to draw on a card tile: "10" for a ten, the suit symbol and its key for the colour. */
export function cardParts(card: number): CardParts {
  const text = cardToDisplay(card);
  const symbol = text.slice(-1);
  const rank = text.slice(0, -1);
  return { rank: rank === 'T' ? '10' : rank, symbol, suit: SYMBOL_SUIT[symbol] ?? 's' };
}

/** "King of spades". */
export function cardWords(card: number): string {
  const { rank, suit } = cardParts(card);
  return cardName({ rank: rank === '10' ? 'T' : rank, suit });
}

/** "king of clubs, nine of diamonds, three of hearts". */
export function flopWords(cards: readonly number[]): string {
  return cards.map((c) => cardWords(c).toLowerCase()).join(', ');
}
