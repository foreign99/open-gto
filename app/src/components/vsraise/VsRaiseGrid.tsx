import type { VsRaiseChart } from '@schema/vs-raise.types';
import type { CSSProperties } from 'react';
import { getVsRaiseCell } from '../../lib/vs-raise';
import { cellAccessibleName, cellFills } from '../../lib/vs-raise-view';
import { CloseMark } from '../grid/CloseMark';
import { HandGrid, type HandGridCell } from '../grid/HandGrid';
import '../../styles/vs-raise.css';

interface VsRaiseGridProps {
  chart: VsRaiseChart;
  selectedHand: string | null;
  /** Called on tap, Enter, Space, and when arrow keys move focus onto a cell. */
  onSelectHand: (hand: string, cell: HTMLButtonElement) => void;
}

const GREY_CELL_LABEL = 'Not in your range here';

/**
 * A chart of the facing-a-raise set on the shared 13 by 13 grid. Each in-range cell is split
 * left to right into one fill for each action the solve uses, as wide as that action's share.
 * A hand outside the hero's range is an empty hatched cell, never a fold.
 */
export function VsRaiseGrid({ chart, selectedHand, onSelectHand }: VsRaiseGridProps) {
  const cellFor = (hand: string): HandGridCell => {
    const cell = getVsRaiseCell(chart, hand);
    if (!cell || !cell.inRange) {
      return {
        label: cell ? cellAccessibleName(chart, cell) : `${hand}: ${GREY_CELL_LABEL.toLowerCase()}`,
        style: {},
        className: 'vr-cell vr-cell-grey',
      };
    }
    const fills = cellFills(chart, cell);
    const only = fills.length === 1 ? fills[0].action : null;
    return {
      label: cellAccessibleName(chart, cell),
      style: {},
      className: `vr-cell ${only === 'fold' ? 'vr-cell-fold' : ''} ${only === 'allin' ? 'vr-cell-allin' : ''}`,
      marks: (
        <>
          <span className="vr-fills" aria-hidden="true">
            {fills.map((fill) => (
              <i
                key={fill.action}
                className="vr-fill"
                data-action={fill.action}
                data-pct={fill.pct}
                style={{ flexBasis: `${fill.widthPct}%` } as CSSProperties}
              />
            ))}
          </span>
          {cell.isClose && <CloseMark />}
        </>
      ),
    };
  };

  return (
    <HandGrid
      label="Starting hands, 13 by 13"
      selectedHand={selectedHand}
      cellFor={cellFor}
      onSelectHand={onSelectHand}
      selectsOnFocus
    />
  );
}
