import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { cardOf, cardParts, cardWords, GRID_RANKS, GRID_SUITS } from './pickerCards';

interface CardGridProps {
  /** Cards that cannot be picked: shown dimmed and disabled. */
  used: ReadonlySet<number>;
  /** The card the slot holds now, where the focus starts. */
  current: number | null;
  /** Wide: a row for each suit, 13 across. Narrow: a row for each rank, 4 across, so cells stay big. */
  narrow: boolean;
  label: string;
  onPick: (card: number) => void;
}

/** The cards in the order they are laid out on screen. */
function layout(narrow: boolean): number[] {
  return narrow
    ? GRID_RANKS.flatMap((rank) => GRID_SUITS.map((suit) => cardOf(rank, suit)))
    : GRID_SUITS.flatMap((suit) => GRID_RANKS.map((rank) => cardOf(rank, suit)));
}

/**
 * All 52 cards. One tap or Enter picks. Arrow keys move over the grid, Home and End go to the
 * ends of a row. The grid is one tab stop and takes the focus when it opens.
 */
export function CardGrid({ used, current, narrow, label, onPick }: CardGridProps) {
  const cards = layout(narrow);
  const columns = narrow ? GRID_SUITS.length : GRID_RANKS.length;
  const start = Math.max(0, current === null ? 0 : cards.indexOf(current));
  const [focus, setFocus] = useState(start);
  const cells = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    cells.current[start]?.focus();
  }, [start]);

  const move = (index: number) => {
    const next = Math.max(0, Math.min(cards.length - 1, index));
    setFocus(next);
    cells.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
    if (event.key in steps) {
      event.preventDefault();
      move(index + steps[event.key]);
    } else if (event.key === 'Home') {
      event.preventDefault();
      move(index - (index % columns));
    } else if (event.key === 'End') {
      event.preventDefault();
      move(index - (index % columns) + columns - 1);
    }
  };

  return (
    <div
      role="group"
      aria-label={label}
      className="pick-grid"
      data-narrow={narrow || undefined}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {cards.map((card, index) => {
        const isUsed = used.has(card);
        const { rank, symbol, suit } = cardParts(card);
        return (
          <button
            key={card}
            ref={(element) => {
              cells.current[index] = element;
            }}
            type="button"
            className="pick-cell focus-ring"
            data-suit={suit}
            data-used={isUsed || undefined}
            tabIndex={index === focus ? 0 : -1}
            aria-disabled={isUsed || undefined}
            aria-label={isUsed ? `${cardWords(card)}, already in the flop` : cardWords(card)}
            onFocus={() => setFocus(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
            onClick={() => {
              if (!isUsed) onPick(card);
            }}
          >
            <span aria-hidden="true">{rank}</span>
            <span aria-hidden="true">{symbol}</span>
          </button>
        );
      })}
    </div>
  );
}
