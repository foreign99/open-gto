import type { CardFace, Suit } from '../../lib/drill';
import '../../styles/cards.css';

export const SUIT_SYMBOL: Record<Suit, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_NAME: Record<Suit, string> = { s: 'spades', h: 'hearts', d: 'diamonds', c: 'clubs' };
const RANK_NAME: Record<string, string> = {
  A: 'Ace',
  K: 'King',
  Q: 'Queen',
  J: 'Jack',
  T: 'Ten',
  '9': 'Nine',
  '8': 'Eight',
  '7': 'Seven',
  '6': 'Six',
  '5': 'Five',
  '4': 'Four',
  '3': 'Three',
  '2': 'Two',
};

/** "King of spades". */
export function cardName(face: CardFace): string {
  return `${RANK_NAME[face.rank] ?? face.rank} of ${SUIT_NAME[face.suit]}`;
}

/**
 * One playing card: the rank and a small suit in the top corner, and a large suit filling the
 * lower half so it reads from across the table. Four-colour deck (see cards.css), and the
 * suit is always also a symbol and in the accessible name, so nothing depends on telling
 * colours apart.
 */
export function PlayingCard({ face }: { face: CardFace }) {
  return (
    <span role="img" aria-label={cardName(face)} className="drill-card" data-suit={face.suit}>
      <span className="drill-card-index" aria-hidden="true">
        <span className="drill-card-rank">{face.rank === 'T' ? '10' : face.rank}</span>
        <span className="drill-card-corner">{SUIT_SYMBOL[face.suit]}</span>
      </span>
      <span className="drill-card-suit" aria-hidden="true">
        {SUIT_SYMBOL[face.suit]}
      </span>
    </span>
  );
}

/** The two hole cards side by side. `compact` is the small size used in lists. */
export function HandCards({
  faces,
  compact = false,
}: {
  faces: readonly [CardFace, CardFace];
  compact?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={`Your hand: ${cardName(faces[0])} and ${cardName(faces[1])}`}
      className={compact ? 'drill-hand-compact flex shrink-0 gap-2' : 'flex justify-center gap-3'}
    >
      <PlayingCard face={faces[0]} />
      <PlayingCard face={faces[1]} />
    </div>
  );
}

const SYMBOL_SUIT: Record<string, Suit> = { '♠': 's', '♥': 'h', '♦': 'd', '♣': 'c' };

/** Text with its suit symbols coloured like the four-colour deck. The symbol stays in the text. */
export function SuitText({ text }: { text: string }) {
  return (
    <>
      {text.split(/([♠♥♦♣])/).map((part, index) => {
        const suit = SYMBOL_SUIT[part];
        return suit ? (
          <span key={index} className={`suit-${suit}`}>
            {part}
          </span>
        ) : (
          part
        );
      })}
    </>
  );
}

/** Two cards that show a hand class: "KTs" as two spades, "KTo" and pairs as a spade and a heart. */
export function exampleFaces(hand: string): [CardFace, CardFace] {
  const second: Suit = hand[2] === 's' ? 's' : 'h';
  return [
    { rank: hand[0], suit: 's' },
    { rank: hand[1], suit: second },
  ];
}
