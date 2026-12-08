import { HAND_GROUPS } from '@schema/hand-groups';
import type { DecodedNodeAction } from '@schema/postflop.types';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import {
  describeActionLabel,
  describeHandKey,
  getPostflopActionToken,
  type MatrixCellSummary,
} from '../lib/postflop';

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

  const tokens = actions.map((a) => getPostflopActionToken(a.kind, a.potPct));

  return (
    <aside
      aria-label="Selected hand"
      aria-live="polite"
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 sm:p-4"
    >
      {cell ? (
        <div>
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-[var(--ink-primary)]">
                {describeHandKey(cell.hand)}{' '}
                <span className="font-mono-num text-sm font-medium text-[var(--ink-muted)]">
                  {cell.hand}
                </span>
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                {cell.combos.length} suit {cell.combos.length === 1 ? 'version' : 'versions'} of
                this hand can get here.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Clear the selected hand"
              className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--border-strong)] text-[var(--ink-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <ul className="mt-3 flex flex-wrap gap-1.5">
            {actions.map((act, idx) => {
              const pct = Math.round(cell.freqs[idx] ?? 0);
              if (pct === 0) return null;
              return (
                <li
                  key={`agg-${act.label}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2 py-1 text-xs"
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-xs border border-[var(--border-strong)]"
                    style={{ backgroundColor: tokens[idx].bg }}
                  />
                  <span className="font-medium text-[var(--ink-primary)]">
                    {describeActionLabel(act)}
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {pct}%
                  </span>
                </li>
              );
            })}
          </ul>

          <h3 className="mt-3.5 text-xs font-semibold text-[var(--ink-muted)]">
            Each suit version on its own
          </h3>
          <ul className="mt-1.5 max-h-80 space-y-2 overflow-y-auto pr-1">
            {cell.combos.map((combo) => (
              <li
                key={combo.comboIndex}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-2.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono-num text-sm font-bold text-[var(--ink-primary)]">
                    {combo.label}
                  </span>
                  <span className="rounded-sm bg-[var(--bg-raised)] px-1.5 py-0.5 text-xs font-medium text-[var(--ink-muted)]">
                    {GROUP_LABELS[combo.group] ?? combo.group}
                  </span>
                </div>

                <div
                  aria-hidden="true"
                  className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-raised)]"
                >
                  {actions.map((act, idx) => {
                    const pct = combo.freqs[idx] ?? 0;
                    if (pct <= 0) return null;
                    return (
                      <div
                        key={`${combo.comboIndex}-${act.label}-${idx}`}
                        style={{ width: `${pct}%`, backgroundColor: tokens[idx].bg }}
                      />
                    );
                  })}
                </div>

                <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-[var(--ink-muted)]">
                  {actions.map((act, idx) => {
                    const pct = combo.freqs[idx] ?? 0;
                    if (pct === 0) return null;
                    return (
                      <span key={`${combo.comboIndex}-t-${act.label}-${idx}`}>
                        {describeActionLabel(act)}:{' '}
                        <strong className="font-mono-num text-[var(--ink-primary)]">{pct}%</strong>
                      </span>
                    );
                  })}
                </p>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="text-sm text-[var(--ink-muted)]">
          <h2 className="font-semibold text-[var(--ink-primary)]">Select a hand</h2>
          <p className="mt-1 text-xs leading-relaxed">
            Tap a hand in the grid, or move to it with the arrow keys and press Enter, to see how
            each suit version of it plays.
          </p>
        </div>
      )}
    </aside>
  );
}
