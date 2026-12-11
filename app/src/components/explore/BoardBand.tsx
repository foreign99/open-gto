import { cardToDisplay } from '@schema/postflop-chunk';
import type { CSSProperties } from 'react';
import type { CardFace, Suit } from '../../lib/drill';
import { cardName, PlayingCard } from '../drill/PlayingCard';
import { MiniCards } from './Cards';

const SYMBOL_SUIT: Record<string, Suit> = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };
const STREET_WORD = { flop: 'Flop', turn: 'Turn', river: 'River' } as const;
const SLOTS = 5;

interface BoardBandProps {
  /** The dealt cards in order: flop, then turn, then river. */
  cards: readonly number[];
  street: keyof typeof STREET_WORD;
  /** The pot in tenths of a big blind, or null when no node is open. */
  pot: number | null;
  /** The moves so far, in words. */
  moves: readonly string[];
  /** Changes when a new scenario opens, so the flop deals in again. */
  dealKey: string;
}

function toFace(card: number): CardFace {
  const text = cardToDisplay(card);
  return { rank: text.slice(0, -1), suit: SYMBOL_SUIT[text.slice(-1)] ?? 's' };
}

/** "Board: king of spades, seven of diamonds, two of clubs". */
export function boardLabel(cards: readonly number[]): string {
  return `Board: ${cards.map((card) => cardName(toFace(card)).toLowerCase()).join(', ')}`;
}

/**
 * The board at the top of an open scenario: five fixed slots so the row never jumps, the pot
 * and street small underneath. The cards use the shared PlayingCard, sized here only.
 */
export function BoardBand({ cards, street, pot, moves, dealKey }: BoardBandProps) {
  return (
    <section aria-label="Board" className="board-band">
      <div role="img" aria-label={boardLabel(cards)} className="board-row">
        {Array.from({ length: SLOTS }, (_, slot) => {
          const card = cards[slot];
          if (card === undefined) {
            return <span key={`empty-${slot}`} aria-hidden="true" className="board-slot" />;
          }
          const style = { '--deal-delay': `${(slot % 3) * 60}ms` } as CSSProperties;
          return (
            <span key={`${dealKey}-${card}`} className="board-card" style={style}>
              <PlayingCard face={toFace(card)} />
            </span>
          );
        })}
      </div>
      <p className="board-meta">
        <span className="board-street">{STREET_WORD[street]}</span>
        {pot !== null && <span>{`Pot ${(pot / 10).toFixed(1)} big blinds`}</span>}
      </p>
      {moves.length > 0 && <p className="board-moves">{moves.join(', then ')}</p>}
    </section>
  );
}

interface BoardStripProps {
  cards: readonly number[];
  street: keyof typeof STREET_WORD;
  /** The pot in tenths of a big blind, or null when no node is open. */
  pot: number | null;
  /** The last move on this street, in words, such as "big blind checks". */
  lastMove: string | null;
}

/**
 * The board as one compact line in the grid heading: the street, small cards, the pot and the move
 * that brought the line here. The cards are named in words for a screen reader.
 */
export function BoardStrip({ cards, street, pot, lastMove }: BoardStripProps) {
  const detail = [pot !== null ? `pot ${(pot / 10).toFixed(1)} big blinds` : null, lastMove].filter(Boolean).join(', ');
  return (
    <>
      <h2 className="pf-heading explore-strip">
        <span className="board-street">{STREET_WORD[street]}</span>
        <span role="img" aria-label={boardLabel(cards)} className="explore-strip-cards">
          <MiniCards cards={cards} />
        </span>
      </h2>
      {detail && <p className="pf-summary explore-strip-line">{detail.charAt(0).toUpperCase() + detail.slice(1)}</p>}
    </>
  );
}
