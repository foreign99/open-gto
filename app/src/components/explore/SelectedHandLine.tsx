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
      className="min-h-11 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--ink-primary)]"
    >
      {cell ? (
        <>
          <span className="font-mono-num mr-2 rounded bg-[var(--brand-primary)] px-2 py-0.5 text-xs font-bold text-[var(--brand-ink)]">
            {cell.hand}
          </span>
          {describeCellStrategy(cell.hand, cell.freqs, actions)}.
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
