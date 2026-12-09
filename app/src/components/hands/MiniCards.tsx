import { cardLabel, cardsLabel } from '../../lib/hand-builder/cards';
import '../../styles/hands.css';

/** Small ivory cards for a list row. Decorative: the same cards are also given as text. */
export function MiniHand({ cards, label }: { cards: readonly string[]; label: string }) {
  if (cards.length === 0) return null;
  return (
    <span className="hand-mini-group">
      <span className="sr-only">{`${label}: ${cardsLabel(cards)}`}</span>
      <span aria-hidden="true" className="hand-mini-cards">
        {cards.map((card) => (
          <span key={card} className="hand-mini" data-suit={card[1]}>
            {cardLabel(card).replace('T', '10')}
          </span>
        ))}
      </span>
    </span>
  );
}
