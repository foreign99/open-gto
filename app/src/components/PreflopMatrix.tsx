import type { HandFrequencies } from '@schema/preflop.types';
import { classifyOpen, raiseFrequency } from '../lib/charts';
import { cellPercent, exactFillStyle, OPEN_STATE_LABEL, openStateStyle } from '../lib/open-state-style';
import { formatPercent, handName } from '../lib/preflop';
import { HandGrid, type HandGridCell } from './grid/HandGrid';

const NO_FREQUENCY: HandFrequencies = { raise: 0, call: 0, fold: 100 };

interface PreflopMatrixProps {
  hands: Record<string, HandFrequencies>;
  /** False: three states (always, sometimes, never). True: every cell shows its exact raise share. */
  showExact: boolean;
  selectedHand: string | null;
  /** True when choosing a hand opens the detail dialog; false when it changes the page itself. */
  opensDialog: boolean;
  /** Called on tap, Enter or Space. `cell` is the button, so the caller can return focus to it. */
  onSelectHand: (hand: string, cell: HTMLButtonElement) => void;
  /** The grid's name for a screen reader. */
  label?: string;
  /** True when moving with the arrow keys should also choose the hand. */
  selectsOnFocus?: boolean;
  /** True when the chart is only shown: its cells are named pictures, not buttons. */
  readOnly?: boolean;
}

function cellName(hand: string, raisePct: number, showExact: boolean): string {
  const state = OPEN_STATE_LABEL[classifyOpen(raisePct)].toLowerCase();
  const base = `${handName(hand)}, ${state}`;
  return showExact ? `${base}, raise ${formatPercent(raisePct)}` : base;
}

/** The opening chart for one seat and raise size, on the shared 13 by 13 grid. */
export function PreflopMatrix({
  hands,
  showExact,
  selectedHand,
  opensDialog,
  onSelectHand,
  label = 'Starting hands, 13 by 13',
  selectsOnFocus = false,
  readOnly = false,
}: PreflopMatrixProps) {
  const cellFor = (hand: string): HandGridCell => {
    const raisePct = raiseFrequency(hands[hand] ?? NO_FREQUENCY);
    const label = cellName(hand, raisePct, showExact);
    if (!showExact) return { label, ...openStateStyle(classifyOpen(raisePct), raisePct), isStatic: readOnly };
    const look = exactFillStyle(raisePct);
    return {
      label,
      style: look.style,
      className: `${look.className} hand-grid-cell-exact`,
      marks: (
        <span className="hand-grid-pct" aria-hidden="true">
          {cellPercent(raisePct)}
        </span>
      ),
      isStatic: readOnly,
    };
  };

  return (
    <HandGrid
      label={label}
      selectedHand={selectedHand}
      cellFor={cellFor}
      onSelectHand={onSelectHand}
      opensDialog={opensDialog}
      selectsOnFocus={selectsOnFocus}
    />
  );
}
