import type { KeyboardEvent } from 'react';
import { useRef } from 'react';
import { ALL_CANONICAL_HANDS } from '@schema/preflop.types';
import { classifyOpen, raiseFrequency } from '../../lib/charts';
import { OPEN_STATE_LABEL, openStateStyle } from '../../lib/open-state-style';
import type { PreflopChart } from '@schema/preflop.types';

const SIZE = 13;

interface HandGridProps {
  chart: PreflopChart;
  selected: string;
  onSelect: (hand: string) => void;
  label: string;
}

function nextIndex(index: number, key: string): number | null {
  const row = Math.floor(index / SIZE);
  const col = index % SIZE;
  if (key === 'ArrowRight') return row * SIZE + Math.min(col + 1, SIZE - 1);
  if (key === 'ArrowLeft') return row * SIZE + Math.max(col - 1, 0);
  if (key === 'ArrowDown') return Math.min(row + 1, SIZE - 1) * SIZE + col;
  if (key === 'ArrowUp') return Math.max(row - 1, 0) * SIZE + col;
  if (key === 'Home') return row * SIZE;
  if (key === 'End') return row * SIZE + SIZE - 1;
  return null;
}

/** The full 13 by 13 opening chart. One tab stop; arrow keys move; focus or click selects. */
export function HandGrid({ chart, selected, onSelect, label }: HandGridProps) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const target = nextIndex(index, event.key);
    if (target === null) return;
    event.preventDefault();
    refs.current[target]?.focus();
  };

  return (
    <div role="group" aria-label={label} className="landing-grid">
      {ALL_CANONICAL_HANDS.map((hand, index) => {
        const freq = chart.hands[hand];
        const pct = freq ? raiseFrequency(freq) : 0;
        const state = classifyOpen(pct);
        const look = openStateStyle(state);
        return (
          <button
            key={hand}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            tabIndex={hand === selected ? 0 : -1}
            aria-pressed={hand === selected}
            aria-label={`${hand}, ${OPEN_STATE_LABEL[state].toLowerCase()}`}
            onClick={() => onSelect(hand)}
            onFocus={() => onSelect(hand)}
            onKeyDown={(event) => onKeyDown(event, index)}
            style={look.style}
            className={`landing-cell font-mono-num focus-ring ${look.className}`}
          >
            {hand}
          </button>
        );
      })}
    </div>
  );
}
