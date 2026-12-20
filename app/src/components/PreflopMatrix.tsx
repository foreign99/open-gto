import type { HandFrequencies } from '@schema/preflop.types';
import { classifyOpen, raiseFrequency } from '../lib/charts';
import { mostPlayedOpening, type ChartStyle } from '../lib/chart-style';
import { closeDecisionText, isCloseHand } from '../lib/close-mark';
import { cellPercent, exactFillStyle, OPEN_STATE_LABEL, openStateStyle } from '../lib/open-state-style';
import { bestEv, evCellColours, formatEvShort, openingEvDecimals, openingHandEv, spokenEv } from '../lib/ev-view';
import { formatPercent, handName } from '../lib/preflop';
import { CloseMark } from './grid/CloseMark';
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
  /**
   * When set, hands marked close get the mark and say so in their name. The number is the
   * threshold in big blinds that the chart was marked with. The page must also show the legend.
   */
  closeThresholdBb?: number;
  /** When set, each cell shows the EV of its best action on a single scale, up to `max` big blinds. */
  evView?: { max: number };
  /**
   * Simplified draws each hand as one solid cell, raise or fold, whichever is played more. Mixed,
   * the default, shows the share. Simplified ignores `showExact`.
   */
  chartStyle?: ChartStyle;
  /** Hands to fade back (see HandGrid). */
  isDimmed?: (hand: string) => boolean;
}

function cellName(hand: string, raisePct: number, showExact: boolean, closeText: string | null): string {
  const state = OPEN_STATE_LABEL[classifyOpen(raisePct)].toLowerCase();
  const base = `${handName(hand)}, ${state}`;
  const named = showExact ? `${base}, raise ${formatPercent(raisePct)}` : base;
  return closeText ? `${named}, ${closeText.toLowerCase()}` : named;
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
  closeThresholdBb,
  evView,
  chartStyle = 'mixed',
  isDimmed,
}: PreflopMatrixProps) {
  const cellFor = (hand: string): HandGridCell => {
    const frequencies = hands[hand] ?? NO_FREQUENCY;
    const raisePct = raiseFrequency(frequencies);
    const isClose = closeThresholdBb !== undefined && isCloseHand(frequencies);
    const closeMark = isClose ? <CloseMark /> : null;
    const label = cellName(hand, raisePct, showExact || (chartStyle === 'mixed' && raisePct > 0 && raisePct < 100), isClose ? closeDecisionText(closeThresholdBb) : null);
    if (evView) {
      const best = bestEv(openingHandEv(frequencies));
      if (best === null) {
        return { label, style: {}, className: 'ev-cell ev-cell-none', marks: closeMark, isStatic: readOnly };
      }
      const decimals = openingEvDecimals(frequencies);
      return {
        label: `${label}, EV of the best action ${spokenEv(best, decimals)}`,
        style: evCellColours(best, evView.max),
        className: 'ev-cell hand-grid-cell-exact',
        marks: (
          <>
            <span className="hand-grid-pct" aria-hidden="true">
              {formatEvShort(best, decimals)}
            </span>
            {closeMark}
          </>
        ),
        isStatic: readOnly,
      };
    }
    if (chartStyle === 'simplified') {
      const action = mostPlayedOpening(frequencies);
      const word = action === 'fold' ? 'fold' : action === 'allin' ? 'all-in' : action;
      const named = `${handName(hand)}, ${word}`;
      const simpleLabel = isClose ? `${named}, ${closeDecisionText(closeThresholdBb).toLowerCase()}` : named;
      return {
        label: simpleLabel,
        ...openStateStyle(action === 'fold' ? 'never' : 'always'),
        marks: closeMark,
        isStatic: readOnly,
      };
    }
    if (!showExact) {
      return { label, ...openStateStyle(classifyOpen(raisePct), raisePct), marks: closeMark, isStatic: readOnly };
    }
    const look = exactFillStyle(raisePct);
    return {
      label,
      style: look.style,
      className: `${look.className} hand-grid-cell-exact`,
      marks: (
        <>
          <span className="hand-grid-pct" aria-hidden="true">
            {cellPercent(raisePct)}
          </span>
          {closeMark}
        </>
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
      isDimmed={isDimmed}
    />
  );
}
