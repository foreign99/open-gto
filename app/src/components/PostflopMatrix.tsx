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
  showBeginnerGuides?: boolean;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
  onHoverHand?: (hand: string | null) => void;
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
  showBeginnerGuides = true,
  selectedHand,
  onSelectHand,
  onHoverHand,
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
      className="w-full min-w-0 rounded-xl border border-[#2E3B4E] bg-[#1B2432] p-1 shadow-sm sm:p-1.5"
      onMouseLeave={() => onHoverHand?.(null)}
    >
      <div
        role="grid"
        aria-label="Postflop 13 by 13 strategy matrix"
        className="grid w-full min-w-0 grid-cols-13 gap-[1.5px] sm:gap-[2px]"
      >
        {RANKS.map((_, row) =>
          RANKS.map((__, col) => {
            const hand = getHandKey(row, col);
            const isPair = row === col;
            const cell = cells[hand];
            const inRange = Boolean(cell?.inRange);
            const isSelected = selectedHand === hand;

            if (!inRange || !cell) {
              return (
                <div
                  key={hand}
                  role="gridcell"
                  aria-label={`${hand}: not in range`}
                  className="font-mono-num flex aspect-square min-w-0 items-center justify-center rounded-[3px] bg-[#253143] text-[9.5px] font-medium tracking-tight text-[#7C8DA3] select-none sm:rounded-[4px] sm:text-xs lg:aspect-auto lg:h-[42px] lg:text-[14px] xl:h-[45px]"
                >
                  {hand}
                </div>
              );
            }

            const solidToken = SIMPLIFIED_BUCKET_TOKENS[cell.dominantBucket];

            let cursor = 0;
            let darkFillPct = 0;
            const stops: string[] = [];
            actions.forEach((_, idx) => {
              const pct = cell.freqs[idx] ?? 0;
              if (pct <= 0) return;
              const next = Math.min(100, cursor + pct);
              stops.push(`${actionTokens[idx].bg} ${cursor.toFixed(1)}% ${next.toFixed(1)}%`);
              if (actionTokens[idx].ink === '#FFFFFF') darkFillPct += pct;
              cursor = next;
            });
            if (cursor < 100) {
              stops.push(`#DDE3EC ${cursor.toFixed(1)}% 100%`);
            }
            const detailedBg = `linear-gradient(90deg, ${stops.join(', ')})`;

            const useLightInk = isSimplifiedView ? solidToken.ink === '#FFFFFF' : darkFillPct >= 45;
            const inkColor = useLightInk ? '#FFFFFF' : '#1E293B';
            const textShadowClass = useLightInk ? 'cell-text-shadow' : 'cell-light-shadow';

            const maxCombos = isPair ? 6 : row < col ? 4 : 12;
            const weightRatio = Math.max(0.08, Math.min(1, cell.totalWeight / maxCombos));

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
                onMouseEnter={() => onHoverHand?.(hand)}
                onFocus={() => onHoverHand?.(hand)}
                onKeyDown={(e) => handleKeyDown(e, row, col)}
                style={{
                  background: isSimplifiedView ? solidToken.bg : detailedBg,
                  color: inkColor,
                }}
                className={`focus-ring font-mono-num ${textShadowClass} ${
                  showBeginnerGuides && isPair ? 'diag-mark' : ''
                } relative flex aspect-square min-w-0 items-center justify-center overflow-hidden rounded-[3px] text-[9.5px] font-bold tracking-tight leading-none transition-transform select-none sm:rounded-[4px] sm:text-xs lg:aspect-auto lg:h-[42px] lg:text-[14px] xl:h-[45px] ${
                  isSelected
                    ? 'z-10 scale-[1.03] ring-2 ring-white ring-offset-1 ring-offset-[#1B2432]'
                    : 'hover:brightness-105'
                }`}
              >
                <span>{hand}</span>

                {isSimplifiedView && cell.isMixed && (
                  <span
                    aria-hidden="true"
                    title="Mixed strategy — tap to see suit combos"
                    style={{ backgroundColor: inkColor }}
                    className="absolute top-[2px] right-[2px] h-[4px] w-[4px] rounded-full opacity-90 sm:top-[3px] sm:right-[3px] sm:h-[5px] sm:w-[5px]"
                  />
                )}

                {/* Subtle bottom weight hairline showing fraction of combos reaching this street */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-0 bottom-0 left-0 h-[3px] bg-black/20"
                >
                  <span
                    style={{ width: `${Math.round(weightRatio * 100)}%` }}
                    className="block h-full bg-white/75"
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
