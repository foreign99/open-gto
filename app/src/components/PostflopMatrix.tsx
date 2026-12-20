import type { DecodedNodeAction } from '@schema/postflop.types';
import { HandGrid, type HandGridCell } from './grid/HandGrid';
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

type ActionToken = ReturnType<typeof getPostflopActionToken>;

const LIGHT_INK = 'var(--ink-primary)';
const DARK_INK = 'var(--act-call-ink)';
const HATCH = 'repeating-linear-gradient(135deg, var(--act-allin-stripe) 0 2px, transparent 2px 5px)';
const LIGHT_INK_SHARE_PCT = 45;
const CELL_EDGE = 'inset 0 0 0 1px var(--cell-edge)';

/** A hand the player cannot hold here: quiet, named, and not a button. */
function outOfRangeCell(hand: string): HandGridCell {
  return {
    label: `${describeHandKey(hand)}: the player would not hold this hand here`,
    style: {
      background: 'var(--matrix-oor-bg)',
      boxShadow: 'inset 0 0 0 1px var(--matrix-oor-edge)',
      color: 'var(--matrix-oor-ink)',
      fontWeight: 500,
    },
    isStatic: true,
  };
}

/** How many of the ways to hold this hand are still possible, as a share of all of them. */
function weightShare(hand: string, totalWeight: number): number {
  const maxCombos = hand.length === 2 ? 6 : hand.endsWith('s') ? 4 : 12;
  return Math.max(0.08, Math.min(1, totalWeight / maxCombos));
}

/** The dot for a mixed hand in the simple view, and the bar that shows how often it is held. */
function CellMarks({ ink, isMixed, share }: { ink: string; isMixed: boolean; share: number }) {
  return (
    <>
      {isMixed && (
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
        <span style={{ width: `${Math.round(share * 100)}%` }} className="block h-full bg-[var(--ink-primary)]" />
      </span>
    </>
  );
}

/** The background gradient for a detailed cell: one band per action, in order. */
function buildBands(
  cell: MatrixCellSummary,
  tokens: ActionToken[],
): { background: string; lightShare: number } {
  let cursor = 0;
  let lightShare = 0;
  const stops: string[] = [];
  const hatches: string[] = [];
  tokens.forEach((token, idx) => {
    const pct = cell.freqs[idx] ?? 0;
    if (pct <= 0) return;
    const next = Math.min(100, cursor + pct);
    stops.push(`${token.bg} ${cursor.toFixed(1)}% ${next.toFixed(1)}%`);
    if (token.hatch) hatches.push(hatchLayer(cursor, next));
    if (token.lightInk) lightShare += pct;
    cursor = next;
  });
  if (cursor < 100) stops.push(`var(--bg-raised) ${cursor.toFixed(1)}% 100%`);
  const base = `linear-gradient(90deg, ${stops.join(', ')})`;
  return { background: [...hatches, base].join(', '), lightShare };
}

/** The stripe over one band of a cell, from `from` to `to` percent across. */
function hatchLayer(from: number, to: number): string {
  const width = to - from;
  const x = width >= 100 ? 0 : (from / (100 - width)) * 100;
  return `${HATCH} ${x.toFixed(2)}% 0 / ${width.toFixed(2)}% 100% no-repeat`;
}

/** The strategy for every starting hand at one decision, on the shared 13 by 13 grid. */
export function PostflopMatrix({
  cells,
  actions,
  isSimplifiedView,
  showBeginnerGuides = true,
  selectedHand,
  onSelectHand,
}: PostflopMatrixProps) {
  const tokens = actions.map((a) => getPostflopActionToken(a.kind, a.potPct));

  const cellFor = (hand: string): HandGridCell => {
    const cell = cells[hand];
    if (!cell?.inRange) return outOfRangeCell(hand);
    const solid = SIMPLIFIED_BUCKET_TOKENS[cell.dominantBucket];
    const bands = buildBands(cell, tokens);
    const useLightInk = isSimplifiedView ? solid.lightInk : bands.lightShare >= LIGHT_INK_SHARE_PCT;
    const ink = isSimplifiedView ? solid.ink : useLightInk ? LIGHT_INK : DARK_INK;
    const isPair = hand.length === 2;
    return {
      label: describeCellStrategy(hand, cell.freqs, actions),
      style: {
        background: isSimplifiedView ? (solid.hatch ? `${HATCH}, ${solid.bg}` : solid.bg) : bands.background,
        boxShadow: CELL_EDGE,
        color: ink,
      },
      className: `${useLightInk ? 'cell-text-shadow' : 'cell-light-shadow'} ${
        showBeginnerGuides && isPair ? 'diag-mark' : ''
      }`,
      marks: (
        <CellMarks
          ink={ink}
          isMixed={isSimplifiedView && cell.isMixed}
          share={weightShare(hand, cell.totalWeight)}
        />
      ),
    };
  };

  return (
    <HandGrid
      label="Strategy for every starting hand. Use the arrow keys to move and Enter to select."
      // A hand that is no longer in range keeps no ring.
      selectedHand={selectedHand !== null && cells[selectedHand]?.inRange ? selectedHand : null}
      cellFor={cellFor}
      onSelectHand={onSelectHand}
    />
  );
}
