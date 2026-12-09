import { HAND_GROUPS } from '@schema/hand-groups';
import type { DecodedNodeAction } from '@schema/postflop.types';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { describeHandKey, type MatrixCellSummary } from '../lib/postflop';
import { SuitText } from './explore/Cards';
import { actionSwatches, StrategyBar, StrategyFigures } from './explore/StrategyBar';

interface ComboInspectorProps {
  cell: MatrixCellSummary | null;
  actions: DecodedNodeAction[];
  onClose: () => void;
}

const GROUP_LABELS = Object.fromEntries(HAND_GROUPS.map((g) => [g.id, g.label]));

/**
 * Detail for the selected hand. A plain panel in the page flow: on a phone it sits under the
 * grid, on a wide screen it is the right-hand column. Nothing here depends on hover.
 */
export function ComboInspector({ cell, actions, onClose }: ComboInspectorProps) {
  useEffect(() => {
    if (!cell) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cell, onClose]);

  const swatches = actionSwatches(actions);

  return (
    <aside aria-label="Selected hand" aria-live="polite" className="panel p-5">
      {cell ? (
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">Selected hand</p>
              <h2 className="display mt-2 text-[1.375rem] text-[var(--ink-primary)]">
                {describeHandKey(cell.hand)}{' '}
                <span className="font-num text-sm font-medium tracking-normal text-[var(--ink-muted)]">
                  {cell.hand}
                </span>
              </h2>
              <p className="mt-1.5 text-[0.8125rem] text-[var(--ink-muted)]">
                {cell.combos.length} suit {cell.combos.length === 1 ? 'version' : 'versions'} of
                this hand can get here.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Clear the selected hand"
              className="btn-quiet focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.625rem] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4 flex flex-col gap-2.5">
            <StrategyBar swatches={swatches} freqs={cell.freqs} />
            <StrategyFigures swatches={swatches} freqs={cell.freqs} minPct={0.5} showLabels />
          </div>

          <h3 className="eyebrow mt-6">Each suit version on its own</h3>
          <ul className="mt-1 max-h-96 overflow-y-auto pr-1">
            {cell.combos.map((combo) => (
              <li
                key={combo.comboIndex}
                className="border-b border-[var(--border-hairline)] py-3 last:border-b-0"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-num text-sm font-semibold text-[var(--ink-primary)]">
                    <SuitText text={combo.label} />
                  </span>
                  <span className="text-xs text-[var(--ink-muted)]">
                    {GROUP_LABELS[combo.group] ?? combo.group}
                  </span>
                </div>
                <div className="mt-2 flex flex-col gap-2">
                  <StrategyBar swatches={swatches} freqs={combo.freqs} size="sm" />
                  <StrategyFigures swatches={swatches} freqs={combo.freqs} minPct={0.5} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="text-sm text-[var(--ink-muted)]">
          <p className="eyebrow">Selected hand</p>
          <h2 className="display mt-2 text-lg text-[var(--ink-primary)]">Select a hand</h2>
          <p className="mt-1.5 text-[0.8125rem] leading-relaxed">
            Tap a hand in the grid, or move to it with the arrow keys and press Enter, to see how
            each suit version of it plays.
          </p>
        </div>
      )}
    </aside>
  );
}
