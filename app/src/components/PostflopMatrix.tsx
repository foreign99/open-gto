import { RANKS } from '@schema/preflop.types';
import type { DecodedNodeAction } from '@schema/postflop.types';
import { useRef, type KeyboardEvent } from 'react';
import {
  getPostflopActionToken,
  SIMPLIFIED_BUCKET_TOKENS,
  type MatrixCellSummary,
} from '../lib/postflop';

interface PostflopMatrixProps {
  cells: Record<string, MatrixCellSummary>;
  actions: DecodedNodeAction[];
  isSimplifiedView: boolean;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
}

function getHandKey(row: number, col: number): string {
  if (row === col) return `${RANKS[row]}${RANKS[col]}`;
  if (row < col) return `${RANKS[row]}${RANKS[col]}s`;
  return `${RANKS[col]}${RANKS[row]}o`;
}

export function PostflopMatrix({
  cells,
  actions,
  isSimplifiedView,
  selectedHand,
  onSelectHand,
}: PostflopMatrixProps) {
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const actionTokens = actions.map((a) => getPostflopActionToken(a.kind, a.potPct));

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, row: number, col: number) => {
    let nextRow = row;
    let nextCol = col;
    if (event.key === 'ArrowRight') nextCol = Math.min(12, col + 1);
    else if (event.key === 'ArrowLeft') nextCol = Math.max(0, col - 1);
    else if (event.key === 'ArrowDown') nextRow = Math.min(12, row + 1);
    else if (event.key === 'ArrowUp') nextRow = Math.max(0, row - 1);
    else return;
    event.preventDefault();
    cellRefs.current[nextRow * 13 + nextCol]?.focus();
  };

  return (
    <div
      role="grid"
      aria-label="Postflop 13 by 13 strategy matrix"
      className="grid w-full min-w-0 grid-cols-13 gap-[1.5px] rounded-xl border border-[#D4DCD5] bg-[#D4DCD5] p-[2px] shadow-2xs sm:gap-[3px] sm:p-[3px]"
    >
      {RANKS.map((_, row) =>
        RANKS.map((__, col) => {
          const hand = getHandKey(row, col);
          const cell = cells[hand];
          const inRange = Boolean(cell?.inRange);
          const isSelected = selectedHand === hand;

          if (!inRange || !cell) {
            return (
              <div
                key={hand}
                role="gridcell"
                aria-label={`${hand}: not in range`}
                className="flex aspect-square min-w-0 items-center justify-center rounded-[3px] bg-[#F3F5F2] text-[9px] font-medium tracking-tighter text-[#9BA8A0] select-none sm:rounded-[4px] sm:text-xs sm:tracking-normal"
              >
                {hand}
              </div>
            );
          }

          const solidToken = SIMPLIFIED_BUCKET_TOKENS[cell.dominantBucket];

          // Build proportional left-to-right gradient across all node actions
          let cursor = 0;
          const stops: string[] = [];
          actions.forEach((_, idx) => {
            const pct = cell.freqs[idx] ?? 0;
            if (pct <= 0) return;
            const next = Math.min(100, cursor + pct);
            stops.push(`${actionTokens[idx].bg} ${cursor.toFixed(1)}% ${next.toFixed(1)}%`);
            cursor = next;
          });
          if (cursor < 100) {
            stops.push(`#E3E8E5 ${cursor.toFixed(1)}% 100%`);
          }
          const detailedBg = `linear-gradient(90deg, ${stops.join(', ')})`;

          const ariaSummary = actions
            .map((a, idx) => `${a.label} ${Math.round(cell.freqs[idx] ?? 0)}%`)
            .join(', ');

          return (
            <button
              key={hand}
              ref={(el) => {
                cellRefs.current[row * 13 + col] = el;
              }}
              type="button"
              role="gridcell"
              aria-label={`${hand}: ${ariaSummary}`}
              aria-pressed={isSelected}
              onClick={() => onSelectHand(hand)}
              onKeyDown={(e) => handleKeyDown(e, row, col)}
              style={{
                background: isSimplifiedView ? solidToken.bg : detailedBg,
                color: solidToken.ink,
              }}
              className={`focus-ring relative flex aspect-square min-w-0 items-center justify-center overflow-hidden rounded-[3px] text-[9px] font-semibold tracking-tighter leading-none transition-transform select-none sm:rounded-[4px] sm:text-xs sm:tracking-normal ${
                isSelected
                  ? 'z-10 ring-2 ring-[#141C18] ring-offset-1 ring-offset-white'
                  : 'hover:brightness-95'
              }`}
            >
              {isSimplifiedView ? (
                <span>{hand}</span>
              ) : (
                <span
                  className={`rounded-[2px] px-0.5 py-[1px] ${
                    cell.isMixed ? 'bg-white/85 text-[#141C18]' : ''
                  }`}
                >
                  {hand}
                </span>
              )}
              {isSimplifiedView && cell.isMixed && (
                <span
                  aria-hidden="true"
                  title="Mixed strategy — tap to see suit combos"
                  style={{ backgroundColor: solidToken.ink }}
                  className="absolute top-[2px] right-[2px] h-[4px] w-[4px] rounded-full opacity-85 sm:top-[3px] sm:right-[3px] sm:h-[5px] sm:w-[5px]"
                />
              )}
            </button>
          );
        }),
      )}
    </div>
  );
}
