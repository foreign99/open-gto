import { RANKS, type HandFrequencies } from '@schema/preflop.types';
import { useRef, useState, type KeyboardEvent } from 'react';
import { classifyOpen, raiseFrequency } from '../lib/charts';
import { exactFillStyle, OPEN_STATE_LABEL, openStateStyle } from '../lib/open-state-style';
import { formatPercent, handAt, handName } from '../lib/preflop';
import '../styles/learn.css';

const LAST = RANKS.length - 1;
const NO_FREQUENCY: HandFrequencies = { raise: 0, call: 0, fold: 100 };

interface PreflopMatrixProps {
  hands: Record<string, HandFrequencies>;
  /** False: three states (always, sometimes, never). True: the fill follows the exact raise share. */
  showExact: boolean;
  selectedHand: string | null;
  /** True when choosing a hand opens the detail dialog; false when it fills a panel in the page. */
  opensDialog: boolean;
  /** Called on tap, Enter or Space. `cell` is the button, so the caller can return focus to it. */
  onSelectHand: (hand: string, cell: HTMLButtonElement) => void;
}

interface Position {
  row: number;
  col: number;
}

/** The cell to focus after an arrow, Home or End key, or null for any other key. */
export function nextPosition(key: string, { row, col }: Position): Position | null {
  switch (key) {
    case 'ArrowRight':
      return { row, col: Math.min(LAST, col + 1) };
    case 'ArrowLeft':
      return { row, col: Math.max(0, col - 1) };
    case 'ArrowDown':
      return { row: Math.min(LAST, row + 1), col };
    case 'ArrowUp':
      return { row: Math.max(0, row - 1), col };
    case 'Home':
      return { row, col: 0 };
    case 'End':
      return { row, col: LAST };
    default:
      return null;
  }
}

function cellName(hand: string, raisePct: number, showExact: boolean): string {
  const state = OPEN_STATE_LABEL[classifyOpen(raisePct)].toLowerCase();
  const base = `${handName(hand)}, ${state}`;
  return showExact ? `${base}, raise ${formatPercent(raisePct)}` : base;
}

/**
 * The 13 by 13 opening chart: pairs on the diagonal, suited hands above it, offsuit below.
 * One tab stop; arrow keys move between cells, Home and End jump along the row.
 */
export function PreflopMatrix({
  hands,
  showExact,
  selectedHand,
  opensDialog,
  onSelectHand,
}: PreflopMatrixProps) {
  const cells = useRef<Array<HTMLButtonElement | null>>([]);
  const [active, setActive] = useState<Position>({ row: 0, col: 0 });

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, from: Position) => {
    const target = nextPosition(event.key, from);
    if (!target) return;
    event.preventDefault();
    setActive(target);
    cells.current[target.row * RANKS.length + target.col]?.focus();
  };

  return (
    <div className="learn-matrix">
      <div role="grid" aria-label="Starting hands, 13 by 13" aria-rowcount={14} aria-colcount={14}>
        <div role="row" className="learn-row">
          <span role="presentation" />
          {RANKS.map((rank) => (
            <span key={rank} role="columnheader" className="learn-head font-mono-num">
              {rank}
            </span>
          ))}
        </div>
        {RANKS.map((rowRank, row) => (
          <div key={rowRank} role="row" className="learn-row">
            <span role="rowheader" className="learn-head font-mono-num">
              {rowRank}
            </span>
            {RANKS.map((colRank, col) => {
              const hand = handAt(row, col);
              const raisePct = raiseFrequency(hands[hand] ?? NO_FREQUENCY);
              const look = showExact
                ? { style: exactFillStyle(raisePct), className: '' }
                : openStateStyle(classifyOpen(raisePct));
              const isActive = active.row === row && active.col === col;
              return (
                <div key={colRank} role="gridcell" className="learn-gridcell">
                  <button
                    ref={(el) => {
                      cells.current[row * RANKS.length + col] = el;
                    }}
                    type="button"
                    tabIndex={isActive ? 0 : -1}
                    aria-label={cellName(hand, raisePct, showExact)}
                    aria-haspopup={opensDialog ? 'dialog' : undefined}
                    aria-pressed={opensDialog ? undefined : selectedHand === hand}
                    data-selected={selectedHand === hand}
                    className={`learn-cell font-mono-num ${look.className}`}
                    style={look.style}
                    onClick={(event) => {
                      setActive({ row, col });
                      onSelectHand(hand, event.currentTarget);
                    }}
                    onKeyDown={(event) => handleKeyDown(event, { row, col })}
                  >
                    {hand}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
