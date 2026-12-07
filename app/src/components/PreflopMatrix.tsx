import { RANKS, type HandFrequencies, type Situation } from '@schema/preflop.types';
import { useRef, type KeyboardEvent } from 'react';
import { classifyHandStrategy, type DominantAction } from '../lib/preflop';

interface PreflopMatrixProps {
  hands: Record<string, HandFrequencies>;
  situation: Situation;
  raiseLabel: string;
  allinLabel?: string;
  isSimplifiedView: boolean;
  showBeginnerGuides?: boolean;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
  onHoverHand?: (hand: string | null) => void;
}

const ALLIN_STYLE = { bg: '#7F1D3A', ink: '#FFFFFF', isDark: true };

const RAISE_COLORS: Record<Situation, { bg: string; ink: string; isDark: boolean }> = {
  open: { bg: '#D8573B', ink: '#FFFFFF', isDark: true },
  'facing-open': { bg: '#C83E37', ink: '#FFFFFF', isDark: true },
  'facing-3bet': { bg: '#C83E37', ink: '#FFFFFF', isDark: true },
};

const CALL_STYLE = { bg: '#0E7C66', ink: '#FFFFFF', isDark: true };
const FOLD_STYLE = { bg: '#DDE3EC', ink: '#334155', isDark: false };

export function getPreflopRaiseColor(situation: Situation): { bg: string; ink: string } {
  return RAISE_COLORS[situation];
}

export function getPreflopAllinColor(): { bg: string; ink: string } {
  return ALLIN_STYLE;
}

function getSolidStyle(
  action: DominantAction,
  situation: Situation,
): { bg: string; ink: string; isDark: boolean } {
  if (action === 'allin') return ALLIN_STYLE;
  if (action === 'raise') return RAISE_COLORS[situation];
  if (action === 'call') return CALL_STYLE;
  return FOLD_STYLE;
}

function getHandKey(row: number, col: number): string {
  if (row === col) return `${RANKS[row]}${RANKS[col]}`;
  if (row < col) return `${RANKS[row]}${RANKS[col]}s`;
  return `${RANKS[col]}${RANKS[row]}o`;
}

export function PreflopMatrix({
  hands,
  situation,
  raiseLabel,
  allinLabel = 'All-In',
  isSimplifiedView,
  showBeginnerGuides = true,
  selectedHand,
  onSelectHand,
  onHoverHand,
}: PreflopMatrixProps) {
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const raisePalette = RAISE_COLORS[situation];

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
        aria-label="13 by 13 starting hand matrix"
        className="grid w-full min-w-0 grid-cols-13 gap-[1.5px] sm:gap-[2px]"
      >
        {RANKS.map((_, row) =>
          RANKS.map((__, col) => {
            const hand = getHandKey(row, col);
            const isPair = row === col;
            const freq = hands[hand] ?? { raise: 0, allin: 0, call: 0, fold: 100 };
            const allinPct = freq.allin ?? 0;
            const { dominant, isMixed } = classifyHandStrategy(freq);
            const isSelected = selectedHand === hand;
            const solid = getSolidStyle(dominant, situation);

            const allinStop = allinPct;
            const raiseStop = allinStop + freq.raise;
            const callStop = raiseStop + freq.call;
            const detailedBg = `linear-gradient(90deg, ${ALLIN_STYLE.bg} 0% ${allinStop}%, ${raisePalette.bg} ${allinStop}% ${raiseStop}%, ${CALL_STYLE.bg} ${raiseStop}% ${callStop}%, ${FOLD_STYLE.bg} ${callStop}% 100%)`;

            const activeDarkFill = allinPct + freq.raise + freq.call >= 45;
            const useLightInk = isSimplifiedView ? solid.isDark : activeDarkFill;
            const inkColor = useLightInk ? '#FFFFFF' : '#1E293B';
            const textShadowClass = useLightInk ? 'cell-text-shadow' : 'cell-light-shadow';

            const ariaParts = [];
            if (allinPct > 0) ariaParts.push(`${allinLabel} ${Math.round(allinPct)}%`);
            ariaParts.push(`${raiseLabel} ${Math.round(freq.raise)}%`);
            ariaParts.push(`Call ${Math.round(freq.call)}%`);
            ariaParts.push(`Fold ${Math.round(freq.fold)}%`);

            return (
              <button
                key={hand}
                ref={(el) => {
                  cellRefs.current[row * 13 + col] = el;
                }}
                type="button"
                role="gridcell"
                aria-label={`${hand}: ${ariaParts.join(', ')}`}
                aria-pressed={isSelected}
                onClick={() => onSelectHand(hand)}
                onMouseEnter={() => onHoverHand?.(hand)}
                onFocus={() => onHoverHand?.(hand)}
                onKeyDown={(e) => handleKeyDown(e, row, col)}
                style={{
                  background: isSimplifiedView ? solid.bg : detailedBg,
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

                {isSimplifiedView && isMixed && (
                  <span
                    aria-hidden="true"
                    title="Mixed frequency hand — tap for exact split"
                    style={{ backgroundColor: inkColor }}
                    className="absolute top-[2px] right-[2px] h-[4px] w-[4px] rounded-full opacity-90 sm:top-[3px] sm:right-[3px] sm:h-[5px] sm:w-[5px]"
                  />
                )}
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
