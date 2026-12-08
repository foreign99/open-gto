import { RANKS } from '@schema/preflop.types';
import type { DecodedNodeAction } from '@schema/postflop.types';
import { useRef, useState, type KeyboardEvent } from 'react';
import '../styles/explore.css';
import {
  describeCellStrategy,
  describeHandKey,
  getPostflopActionToken,
  SIMPLIFIED_BUCKET_TOKENS,
  type MatrixCellSummary,
} from '../lib/postflop';

interface PostflopMatrixProps {
  cells: Record<string, MatrixCellSummary>;
  actions: DecodedNodeAction[];
  isSimplifiedView: boolean;
  showBeginnerGuides?: boolean;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
}

const SIZE = 13;
const LIGHT_INK = 'var(--ink-primary)';
const DARK_INK = 'var(--action-raise-mid-ink)';
const LIGHT_INK_SHARE_PCT = 45;

function getHandKey(row: number, col: number): string {
  if (row === col) return `${RANKS[row]}${RANKS[col]}`;
  if (row < col) return `${RANKS[row]}${RANKS[col]}s`;
  return `${RANKS[col]}${RANKS[row]}o`;
}

function handIndex(hand: string): number {
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (getHandKey(Math.floor(i / SIZE), i % SIZE) === hand) return i;
  }
  return -1;
}

function firstLitCell(cells: Record<string, MatrixCellSummary>): number {
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (cells[getHandKey(Math.floor(i / SIZE), i % SIZE)]?.inRange) return i;
  }
  return 0;
}

/** The background gradient for a detailed cell: one band per action, in order. */
function buildBands(
  cell: MatrixCellSummary,
  tokens: ReturnType<typeof getPostflopActionToken>[],
): { background: string; lightShare: number } {
  let cursor = 0;
  let lightShare = 0;
  const stops: string[] = [];
  tokens.forEach((token, idx) => {
    const pct = cell.freqs[idx] ?? 0;
    if (pct <= 0) return;
    const next = Math.min(100, cursor + pct);
    stops.push(`${token.bg} ${cursor.toFixed(1)}% ${next.toFixed(1)}%`);
    if (token.lightInk) lightShare += pct;
    cursor = next;
  });
  if (cursor < 100) stops.push(`var(--bg-raised) ${cursor.toFixed(1)}% 100%`);
  return { background: `linear-gradient(90deg, ${stops.join(', ')})`, lightShare };
}

export function PostflopMatrix({
  cells,
  actions,
  isSimplifiedView,
  showBeginnerGuides = true,
  selectedHand,
  onSelectHand,
}: PostflopMatrixProps) {
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [tabStop, setTabStop] = useState<number | null>(null);
  const tokens = actions.map((a) => getPostflopActionToken(a.kind, a.potPct));

  const isLit = (index: number) =>
    Boolean(cells[getHandKey(Math.floor(index / SIZE), index % SIZE)]?.inRange);
  const selectedIndex = selectedHand ? handIndex(selectedHand) : -1;
  const activeStop =
    tabStop !== null && isLit(tabStop)
      ? tabStop
      : selectedIndex >= 0 && isLit(selectedIndex)
        ? selectedIndex
        : firstLitCell(cells);

  const moveFocus = (row: number, col: number, dRow: number, dCol: number) => {
    let r = row + dRow;
    let c = col + dCol;
    while (r >= 0 && r < SIZE && c >= 0 && c < SIZE) {
      const target = cellRefs.current[r * SIZE + c];
      if (target) {
        target.focus();
        return;
      }
      r += dRow;
      c += dCol;
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, row: number, col: number) => {
    const moves: Record<string, [number, number]> = {
      ArrowRight: [0, 1],
      ArrowLeft: [0, -1],
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    moveFocus(row, col, move[0], move[1]);
  };

  return (
    <div className="w-full min-w-0 rounded-xl border border-[var(--matrix-tray-border)] bg-[var(--matrix-tray)] p-1 sm:p-1.5">
      <div
        role="group"
        aria-label="Strategy for every starting hand. Use the arrow keys to move and Enter to select."
        className="grid w-full min-w-0 grid-cols-13 gap-[1.5px] sm:gap-[2px]"
      >
        {RANKS.map((_, row) =>
          RANKS.map((__, col) => {
            const index = row * SIZE + col;
            const hand = getHandKey(row, col);
            const cell = cells[hand];
            const textClass =
              'font-mono-num text-xs leading-none font-bold tracking-tight lg:text-sm';

            if (!cell?.inRange) {
              return (
                <div
                  key={hand}
                  role="img"
                  aria-label={`${describeHandKey(hand)}: the player would not hold this hand here`}
                  className={`explore-cell ${textClass} flex items-center justify-center rounded-[3px] bg-[var(--matrix-oor-bg)] shadow-[inset_0_0_0_1px_var(--matrix-oor-edge)] font-medium text-[var(--matrix-oor-ink)] select-none sm:rounded-[4px]`}
                >
                  {hand}
                </div>
              );
            }

            const isSelected = selectedHand === hand;
            const solid = SIMPLIFIED_BUCKET_TOKENS[cell.dominantBucket];
            const bands = buildBands(cell, tokens);
            const useLightInk = isSimplifiedView
              ? solid.lightInk
              : bands.lightShare >= LIGHT_INK_SHARE_PCT;
            const ink = isSimplifiedView ? solid.ink : useLightInk ? LIGHT_INK : DARK_INK;
            const maxCombos = row === col ? 6 : row < col ? 4 : 12;
            const weightRatio = Math.max(0.08, Math.min(1, cell.totalWeight / maxCombos));

            return (
              <button
                key={hand}
                ref={(el) => {
                  cellRefs.current[index] = el;
                }}
                type="button"
                aria-label={describeCellStrategy(hand, cell.freqs, actions)}
                aria-pressed={isSelected}
                tabIndex={index === activeStop ? 0 : -1}
                onClick={() => onSelectHand(hand)}
                onFocus={() => setTabStop(index)}
                onKeyDown={(e) => handleKeyDown(e, row, col)}
                style={{
                  background: isSimplifiedView ? solid.bg : bands.background,
                  color: ink,
                }}
                className={`explore-cell ${textClass} ${
                  useLightInk ? 'cell-text-shadow' : 'cell-light-shadow'
                } ${showBeginnerGuides && row === col ? 'diag-mark' : ''} ${
                  isSelected ? 'explore-cell-selected' : ''
                } relative flex items-center justify-center overflow-hidden rounded-[3px] select-none sm:rounded-[4px]`}
              >
                <span>{hand}</span>

                {isSimplifiedView && cell.isMixed && (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: ink }}
                    className="absolute top-[2px] right-[2px] h-[5px] w-[5px] rounded-full sm:top-[3px] sm:right-[3px] sm:h-[6px] sm:w-[6px]"
                  />
                )}

                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 bottom-0 left-0 h-[3px] bg-[var(--bg-canvas)]"
                >
                  <span
                    style={{ width: `${Math.round(weightRatio * 100)}%` }}
                    className="block h-full bg-[var(--ink-primary)]"
                  />
                </span>
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
