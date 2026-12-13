import { useRef, useState, type KeyboardEvent } from 'react';
import { PICKER_CARDS, PICKER_RANKS, cardLabel, faceOf } from '../../lib/hand-builder/cards';
import { cardName } from '../drill/PlayingCard';
import '../../styles/hands.css';

interface CardPickerProps {
  /** Cards that cannot be picked again: shown dimmed, never hidden, so the grid does not shift. */
  used: ReadonlySet<string>;
  /** Optional card currently in the slot being replaced: shown with a gold ring. */
  current?: string | null;
  onPick: (card: string) => void;
  /** Names the grid for a screen reader: "Your cards", "Flop". */
  label: string;
}

const COLUMNS = PICKER_RANKS.length;

/**
 * All 52 cards in four rows of thirteen. One tap picks a card. Arrow keys move over the grid
 * and Enter picks. Used cards stay in place, dimmed and marked as used. The grid is one tab stop.
 */
export function CardPicker({ used, current = null, onPick, label }: CardPickerProps) {
  const [focus, setFocus] = useState(0);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (index: number) => {
    const next = Math.max(0, Math.min(PICKER_CARDS.length - 1, index));
    setFocus(next);
    cells.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLUMNS, ArrowDown: COLUMNS };
    if (event.key in steps) {
      event.preventDefault();
      move(index + steps[event.key]);
    } else if (event.key === 'Home') {
      event.preventDefault();
      move(index - (index % COLUMNS));
    } else if (event.key === 'End') {
      event.preventDefault();
      move(index - (index % COLUMNS) + COLUMNS - 1);
    }
  };

  return (
    <div className="hb-grid-cards" role="group" aria-label={label}>
      {PICKER_CARDS.map((card, index) => {
        const isUsed = used.has(card);
        const isCurrent = current === card;
        const name = cardName(faceOf(card));
        return (
          <button
            key={card}
            ref={(element) => {
              cells.current[index] = element;
            }}
            type="button"
            className="hb-cell focus-ring"
            data-suit={card[1]}
            data-card={card}
            data-used={isUsed || undefined}
            data-current={isCurrent || undefined}
            tabIndex={index === focus ? 0 : -1}
            aria-disabled={isUsed || undefined}
            aria-current={isCurrent ? 'true' : undefined}
            aria-label={isUsed ? `${name}, already used` : isCurrent ? `${name}, current card` : name}
            onFocus={() => setFocus(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
            onClick={() => {
              if (!isUsed) onPick(card);
            }}
          >
            <span aria-hidden="true" className="hb-cell-rank">
              {card[0] === 'T' ? '10' : card[0]}
            </span>
            <span aria-hidden="true" className="hb-cell-suit">
              {cardLabel(card).slice(-1)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

