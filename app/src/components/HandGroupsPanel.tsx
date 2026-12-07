import type { DecodedNodeAction } from '@schema/postflop.types';
import { getPostflopActionToken, type HandGroupSummary } from '../lib/postflop';

interface HandGroupsPanelProps {
  groups: HandGroupSummary[];
  actions: DecodedNodeAction[];
}

export function HandGroupsPanel({ groups, actions }: HandGroupsPanelProps) {
  const tokens = actions.map((a) => getPostflopActionToken(a.kind, a.potPct));

  if (groups.length === 0) {
    return (
      <div className="rounded-xl border border-[#D5DEE9] bg-white p-6 text-sm text-[#475569]">
        No in-range combos at this node.
      </div>
    );
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-[#D5DEE9] bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#E6EDF5] pb-2.5">
        <h2 className="text-sm font-bold text-[#0F172A]">Strategy by hand strength</h2>
        <span className="text-xs text-[#475569]">Weighted by combo reach frequency</span>
      </div>

      <ul className="divide-y divide-[#E6EDF5]">
        {groups.map((group) => (
          <li key={group.id} className="py-3 first:pt-1 last:pb-1">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <span className="text-sm font-semibold text-[#0F172A]">{group.label}</span>
                <span className="ml-2 text-xs text-[#475569]">{group.hint}</span>
              </div>
              <span className="font-mono-num text-xs font-medium text-[#475569]">
                {group.rangeSharePct.toFixed(1)}% of range ({group.comboWeight.toFixed(1)} combos)
              </span>
            </div>

            <div
              aria-hidden="true"
              className="mt-2 flex h-3 w-full overflow-hidden rounded-full bg-[#DDE3EC]"
            >
              {actions.map((act, idx) => {
                const pct = group.freqs[idx] ?? 0;
                if (pct < 0.5) return null;
                return (
                  <div
                    key={`${group.id}-${act.label}`}
                    style={{ width: `${pct}%`, backgroundColor: tokens[idx].bg }}
                  />
                );
              })}
            </div>

            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {actions.map((act, idx) => {
                const pct = group.freqs[idx] ?? 0;
                if (pct < 2) return null;
                return (
                  <span
                    key={`${group.id}-lbl-${act.label}`}
                    className="inline-flex items-center gap-1 text-[#0F172A]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 rounded-xs"
                      style={{ backgroundColor: tokens[idx].bg }}
                    />
                    <span>{act.label}</span>
                    <span className="font-mono-num font-semibold text-[#475569]">
                      {Math.round(pct)}%
                    </span>
                  </span>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
