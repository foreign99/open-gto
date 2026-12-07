import { RANKS, type HandFrequencies, type Situation } from '@schema/preflop.types';
import { useRef, type KeyboardEvent } from 'react';
import { classifyHandStrategy, type DominantAction } from '../lib/preflop';

interface PreflopMatrixProps {
  hands: Record<string, HandFrequencies>;
  situation: Situation;
  raiseLabel: string;
  allinLabel?: string;
  isSimplifiedView: boolean;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
}

const ALLIN_STYLE = { bg: '#8E1C14', ink: '#FFFFFF' };

const RAISE_COLORS: Record<Situation, { bg: string; ink: string }> = {
  open: { bg: '#E07126', ink: '#1C0C02' },
  'facing-open': { bg: '#C43E1A', ink: '#FFFFFF' },
  'facing-3bet': { bg: '#C43E1A', ink: '#FFFFFF' },
};

const CALL_STYLE = { bg: '#1B7A47', ink: '#FFFFFF' };
const FOLD_STYLE = { bg: '#E3E8E5', ink: '#3C4B44' };

export function getPreflopRaiseColor(situation: Situation): { bg: string; ink: string } {
  return RAISE_COLORS[situation];
}

export function getPreflopAllinColor(): { bg: string; ink: string } {
  return ALLIN_STYLE;
}

function getSolidStyle(action: DominantAction, situation: Situation): { bg: string; ink: string } {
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
  selectedHand,
  onSelectHand,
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
      role="grid"
      aria-label="13 by 13 starting hand matrix"
      className="grid w-full min-w-0 grid-cols-13 gap-[1.5px] rounded-xl border border-[#D4DCD5] bg-[#D4DCD5] p-[2px] shadow-2xs sm:gap-[3px] sm:p-[3px]"
    >
      {RANKS.map((_, row) =>
        RANKS.map((__, col) => {
          const hand = getHandKey(row, col);
          const freq = hands[hand] ?? { raise: 0, allin: 0, call: 0, fold: 100 };
          const allinPct = freq.allin ?? 0;
          const { dominant, isMixed } = classifyHandStrategy(freq);
          const isSelected = selectedHand === hand;
          const solid = getSolidStyle(dominant, situation);

          const allinStop = allinPct;
          const raiseStop = allinStop + freq.raise;
          const callStop = raiseStop + freq.call;
          const detailedBg = `linear-gradient(90deg, ${ALLIN_STYLE.bg} 0% ${allinStop}%, ${raisePalette.bg} ${allinStop}% ${raiseStop}%, ${CALL_STYLE.bg} ${raiseStop}% ${callStop}%, ${FOLD_STYLE.bg} ${callStop}% 100%)`;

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
              onKeyDown={(e) => handleKeyDown(e, row, col)}
              style={{
                background: isSimplifiedView ? solid.bg : detailedBg,
                color: solid.ink,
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
                    isMixed ? 'bg-white/85 text-[#141C18]' : ''
                  }`}
                >
                  {hand}
                </span>
              )}

              {isSimplifiedView && isMixed && (
                <span
                  aria-hidden="true"
                  title="Mixed frequency hand — tap for exact split"
                  style={{ backgroundColor: solid.ink }}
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
