import { cardToDisplay } from '@schema/postflop-chunk';
import '../../styles/cards.css';

const SUIT_CLASS: Record<string, { key: string; text: string }> = {
  '♠': { key: 's', text: 'suit-s' },
  '♥': { key: 'h', text: 'suit-h' },
  '♦': { key: 'd', text: 'suit-d' },
  '♣': { key: 'c', text: 'suit-c' },
};

/** Small ivory cards, four-colour deck. Decorative: the caller names the cards in text. */
export function MiniCards({ cards }: { cards: readonly number[] }) {
  return (
    <span aria-hidden="true" className="mini-cards">
      {cards.map((card) => {
        const text = cardToDisplay(card);
        const suit = text.slice(-1);
        const rank = text.slice(0, -1);
        return (
          <span key={card} className="mini-card" data-suit={SUIT_CLASS[suit]?.key}>
            <span>{rank === 'T' ? '10' : rank}</span>
            <span>{suit}</span>
          </span>
        );
      })}
    </span>
  );
}

/** Text such as "A♠ 7♦ 2♣" with each suit symbol in its four-colour ink. */
export function SuitText({ text }: { text: string }) {
  return (
    <>
      {Array.from(text).map((char, idx) => {
        const suit = SUIT_CLASS[char];
        return suit ? (
          <span key={idx} className={suit.text}>
            {char}
          </span>
        ) : (
          char
        );
      })}
    </>
  );
}
