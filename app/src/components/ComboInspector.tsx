import { HAND_GROUPS } from '@schema/hand-groups';
import type { DecodedNodeAction } from '@schema/postflop.types';
import { X } from 'lucide-react';
import { useEffect } from 'react';
import { getPostflopActionToken, type MatrixCellSummary } from '../lib/postflop';

interface ComboInspectorProps {
  cell: MatrixCellSummary | null;
  actions: DecodedNodeAction[];
  onClose: () => void;
}

const GROUP_LABELS = Object.fromEntries(HAND_GROUPS.map((g) => [g.id, g.label]));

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

  const body = cell ? (
    <div>
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="font-mono-num text-xl font-bold text-[#0F172A]">{cell.hand}</span>
          <p className="text-xs text-[#475569]">
            {cell.combos.length} suit combo{cell.combos.length === 1 ? '' : 's'} in range (
            {cell.totalWeight.toFixed(2)} weight)
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close combo inspector"
          className="focus-ring rounded-lg border border-[#D5DEE9] p-1.5 text-[#475569] hover:bg-[#F1F5F9]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Aggregate frequencies */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {actions.map((act, idx) => (
          <span
            key={`agg-${act.label}`}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D5DEE9] bg-[#F8FAFC] px-2 py-1 text-xs"
          >
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: tokens[idx].bg }}
            />
            <span className="font-medium text-[#0F172A]">{act.label}</span>
            <span className="font-mono-num font-semibold text-[#475569]">
              {Math.round(cell.freqs[idx] ?? 0)}%
            </span>
          </span>
        ))}
      </div>

      {/* Suit-specific combos */}
      <div className="mt-3.5 max-h-[320px] space-y-2 overflow-y-auto pr-1">
        {cell.combos.map((combo) => (
          <div
            key={combo.comboIndex}
            className="rounded-lg border border-[#E6EDF5] bg-[#F8FAFC] p-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-mono-num font-bold text-[#0F172A]">{combo.label}</span>
              <span className="rounded-sm bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#475569] ring-1 ring-[#D5DEE9]">
                {GROUP_LABELS[combo.group] ?? combo.group}
              </span>
            </div>

            <div
              aria-hidden="true"
              className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-[#DDE3EC]"
            >
              {actions.map((act, idx) => {
                const pct = combo.freqs[idx] ?? 0;
                if (pct <= 0) return null;
                return (
                  <div
                    key={`${combo.comboIndex}-${act.label}`}
                    style={{ width: `${pct}%`, backgroundColor: tokens[idx].bg }}
                  />
                );
              })}
            </div>

            <div className="mt-1 flex flex-wrap gap-x-2.5 text-[11px] text-[#475569]">
              {actions.map((act, idx) => {
                const pct = combo.freqs[idx] ?? 0;
                if (pct === 0) return null;
                return (
                  <span key={`${combo.comboIndex}-t-${act.label}`}>
                    {act.label}:{' '}
                    <strong className="font-mono-num text-[#0F172A]">{pct}%</strong>
                  </span>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  ) : (
    <div className="text-sm text-[#475569]">
      <p className="font-semibold text-[#0F172A]">Tap any hand in the grid</p>
      <p className="mt-1 text-xs leading-relaxed">
        Inspect each individual suit combination (flush draws, backdoor draws, blockers) and its
        exact postflop mix.
      </p>
    </div>
  );

  return (
    <>
      <aside
        aria-label="Combo inspector"
        className="hidden rounded-xl border border-[#D5DEE9] bg-white p-4 xl:block"
      >
        {body}
      </aside>

      {cell && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${cell.hand} suit combos`}
          className="fixed inset-0 z-50 flex items-end bg-[#0F172A]/45 xl:hidden"
          onClick={onClose}
        >
          <div
            className="w-full rounded-t-2xl border-t border-[#D5DEE9] bg-white p-5 pb-7 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#D5DEE9]" aria-hidden="true" />
            {body}
          </div>
        </div>
      )}
    </>
  );
}
