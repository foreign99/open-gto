import type { DecodedNodeAction } from '@schema/postflop.types';
import { describeCellStrategy, type MatrixCellSummary } from '../../lib/postflop';

interface SelectedHandLineProps {
  cell: MatrixCellSummary | null;
  actions: DecodedNodeAction[];
}

/** One line under the grid that answers "what does this hand do?" for the selected hand. */
export function SelectedHandLine({ cell, actions }: SelectedHandLineProps) {
  return (
    <p
      aria-live="polite"
      className="flex min-h-11 items-start gap-2.5 px-1 text-sm leading-relaxed text-[var(--ink-primary)]"
    >
      {cell ? (
        <>
          <span className="font-num btn-metal mt-px shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold">
            {cell.hand}
          </span>
          <span>{describeCellStrategy(cell.hand, cell.freqs, actions)}.</span>
        </>
      ) : (
        <span className="text-[var(--ink-muted)]">
          Tap a hand, or move to it with the arrow keys and press Enter, to see what the player
          does with it.
        </span>
      )}
    </p>
  );
}
