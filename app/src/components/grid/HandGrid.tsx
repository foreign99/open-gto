import { RANKS } from '@schema/preflop.types';
import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { handAt } from '../../lib/preflop';
import '../../styles/hand-grid.css';

const LAST = RANKS.length - 1;

export interface Position {
  row: number;
  col: number;
}

/** How one hand is drawn and named. */
export interface HandGridCell {
  /** What a screen reader says for this cell. */
  label: string;
  style: CSSProperties;
  className?: string;
  /** True for a hand that cannot be chosen here: it is drawn and named, but is not a button. */
  isStatic?: boolean;
  /** Small marks drawn inside the cell, on top of the hand's name. */
  marks?: ReactNode;
}

interface HandGridProps {
  /** The grid's name for a screen reader. */
  label: string;
  selectedHand: string | null;
  cellFor: (hand: string, at: Position) => HandGridCell;
  /** Called on tap, Enter or Space. `cell` is the button, so the caller can return focus to it. */
  onSelectHand: (hand: string, cell: HTMLButtonElement) => void;
  /** True when choosing a hand opens a dialog; otherwise the chosen cell reads as pressed. */
  opensDialog?: boolean;
  /** True when moving with the arrow keys should also choose the hand. */
  selectsOnFocus?: boolean;
  /** Hands to fade back, for example every hand outside a chosen group. Fading is a look only: the cells stay buttons. */
  isDimmed?: (hand: string) => boolean;
}

const STEPS: Record<string, readonly [number, number]> = {
  ArrowRight: [0, 1],
  ArrowLeft: [0, -1],
  ArrowDown: [1, 0],
  ArrowUp: [-1, 0],
};

const isInside = ({ row, col }: Position) => row >= 0 && row <= LAST && col >= 0 && col <= LAST;

/** Home and End: the first or last cell of the row that can take focus. */
function rowEnd(key: 'Home' | 'End', from: Position, canFocus: (at: Position) => boolean): Position {
  const cols = RANKS.map((_, col) => (key === 'Home' ? col : LAST - col));
  const col = cols.find((candidate) => canFocus({ row: from.row, col: candidate }));
  return col === undefined ? from : { row: from.row, col };
}

/**
 * The cell to focus after an arrow, Home or End key, or null for any other key. Cells that
 * cannot take focus are stepped over, and the edge of the grid stops the move.
 */
export function nextPosition(
  key: string,
  from: Position,
  canFocus: (at: Position) => boolean = () => true,
): Position | null {
  if (key === 'Home' || key === 'End') return rowEnd(key, from, canFocus);
  const step = STEPS[key];
  if (!step) return null;
  let at = { row: from.row + step[0], col: from.col + step[1] };
  while (isInside(at)) {
    if (canFocus(at)) return at;
    at = { row: at.row + step[0], col: at.col + step[1] };
  }
  return from;
}

/** Where a hand such as AKs, T9o or 77 sits: suited above the diagonal, offsuit below. */
export function positionOf(hand: string): Position | null {
  const high = RANKS.indexOf(hand[0] as (typeof RANKS)[number]);
  const low = RANKS.indexOf(hand[1] as (typeof RANKS)[number]);
  if (high < 0 || low < 0) return null;
  return hand.endsWith('o') ? { row: low, col: high } : { row: high, col: low };
}

const samePlace = (a: Position | null, b: Position) => a !== null && a.row === b.row && a.col === b.col;

/** The cell's own style plus its step in the fill wave: AA is 0, 22 is 24 (styles/hand-grid.css). */
const waveStyle = (cell: HandGridCell, at: Position) =>
  ({ ...cell.style, '--cell-wave': at.row + at.col }) as CSSProperties;

/** The hand's name with its "s" or "o" set smaller, so the two ranks read first. */
function HandName({ hand }: { hand: string }) {
  const suffix = hand.length === 3 ? hand[2] : '';
  return (
    <span className="hand-grid-hand">
      {hand.slice(0, 2)}
      {suffix && <span className="hand-grid-suffix">{suffix}</span>}
    </span>
  );
}

/** The ring around the chosen hand. It slides from one cell to the next. */
function SelectionRing({ at }: { at: Position | null }) {
  return (
    <div className="hand-grid-ring-layer" aria-hidden="true">
      {at && (
        <span
          className="hand-grid-ring"
          style={{ '--ring-row': at.row, '--ring-col': at.col } as CSSProperties}
        />
      )}
    </div>
  );
}

/**
 * The 13 by 13 grid of starting hands: pairs on the diagonal, suited hands above it, offsuit
 * below. Learn, the landing page and Explore all draw it with this component, so it has one
 * size rule, one look and one way of moving. One tab stop; arrow keys move between cells,
 * Home and End jump along the row.
 */
export function HandGrid({
  label,
  selectedHand,
  cellFor,
  onSelectHand,
  opensDialog = false,
  selectsOnFocus = false,
  isDimmed,
}: HandGridProps) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const crosshair = useCrosshair();
  const [focused, setFocused] = useState<Position | null>(null);
  const cells = RANKS.map((_, row) => RANKS.map((__, col) => cellFor(handAt(row, col), { row, col })));
  const canFocus = ({ row, col }: Position) => !cells[row][col].isStatic;
  const selectedAt = selectedHand === null ? null : positionOf(selectedHand);
  const tabStop = [focused, selectedAt].find((at): at is Position => at !== null && canFocus(at)) ?? firstFocusable(canFocus);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, from: Position) => {
    const target = nextPosition(event.key, from, canFocus);
    if (!target) return;
    event.preventDefault();
    buttons.current[target.row * RANKS.length + target.col]?.focus();
  };

  const renderCell = (at: Position) => {
    const hand = handAt(at.row, at.col);
    const cell = cells[at.row][at.col];
    const className = `hand-grid-cell font-num ${cell.className ?? ''}${isDimmed?.(hand) ? ' hand-grid-cell-dim' : ''}`;
    if (cell.isStatic) {
      return (
        <span
          role="img"
          aria-label={cell.label}
          data-hand={hand}
          data-row={at.row}
          data-col={at.col}
          className={className}
          style={waveStyle(cell, at)}
        >
          <HandName hand={hand} />
          {cell.marks}
        </span>
      );
    }
    const isSelected = selectedHand === hand;
    return (
      <button
        ref={(el) => {
          buttons.current[at.row * RANKS.length + at.col] = el;
        }}
        type="button"
        tabIndex={samePlace(tabStop, at) ? 0 : -1}
        aria-label={cell.label}
        aria-haspopup={opensDialog ? 'dialog' : undefined}
        aria-pressed={opensDialog ? undefined : isSelected}
        data-hand={hand}
        data-row={at.row}
        data-col={at.col}
        className={className}
        style={waveStyle(cell, at)}
        onClick={(event) => onSelectHand(hand, event.currentTarget)}
        onFocus={(event) => {
          setFocused(at);
          if (selectsOnFocus && !isSelected) onSelectHand(hand, event.currentTarget);
        }}
        onKeyDown={(event) => handleKeyDown(event, at)}
      >
        <HandName hand={hand} />
        {cell.marks}
      </button>
    );
  };

  return (
    <div className="hand-grid">
      <div
        ref={crosshair.bodyRef}
        role="grid"
        aria-label={label}
        aria-rowcount={14}
        aria-colcount={14}
        className="hand-grid-body"
        onPointerOver={crosshair.onPointerOver}
        onPointerLeave={crosshair.onPointerLeave}
      >
        <div role="row" className="hand-grid-row hand-grid-heads">
          <span role="presentation" />
          {RANKS.map((rank, col) => (
            <span
              key={rank}
              role="columnheader"
              data-col={col}
              data-active={selectedAt?.col === col || undefined}
              className="hand-grid-head font-num"
            >
              {rank}
            </span>
          ))}
        </div>
        {RANKS.map((rowRank, row) => (
          <div key={rowRank} role="row" className="hand-grid-row">
            <span
              role="rowheader"
              data-row={row}
              data-active={selectedAt?.row === row || undefined}
              className="hand-grid-head font-num"
            >
              {rowRank}
            </span>
            {RANKS.map((colRank, col) => (
              <div key={colRank} role="gridcell" className="hand-grid-slot">
                {renderCell({ row, col })}
              </div>
            ))}
          </div>
        ))}
        <SelectionRing at={selectedAt} />
      </div>
    </div>
  );
}

/**
 * Marks the row and column of the hand under a mouse pointer (data-line), and the grid as
 * hovered (data-hovering), so the CSS can draw a crosshair. Set on the DOM directly: these
 * attributes are not rendered by React, so a re-render never fights them, and moving the
 * pointer does not re-render 169 cells.
 */
function useCrosshair() {
  const bodyRef = useRef<HTMLDivElement>(null);
  const clear = () => {
    const body = bodyRef.current;
    if (!body) return;
    body.removeAttribute('data-hovering');
    body.querySelectorAll('[data-line]').forEach((el) => el.removeAttribute('data-line'));
  };
  const onPointerOver = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-row][data-col]');
    const body = bodyRef.current;
    if (!cell || !body) return;
    clear();
    const { row, col } = cell.dataset;
    body.setAttribute('data-hovering', '');
    body
      .querySelectorAll(`[data-row="${row}"], [data-col="${col}"]`)
      .forEach((el) => el.setAttribute('data-line', ''));
  };
  return { bodyRef, onPointerOver, onPointerLeave: clear };
}

function firstFocusable(canFocus: (at: Position) => boolean): Position {
  for (let row = 0; row <= LAST; row++) {
    for (let col = 0; col <= LAST; col++) {
      if (canFocus({ row, col })) return { row, col };
    }
  }
  return { row: 0, col: 0 };
}
