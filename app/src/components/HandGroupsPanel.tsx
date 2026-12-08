import type { DecodedNodeAction } from '@schema/postflop.types';
import {
  describeActionLabel,
  getPostflopActionToken,
  type HandGroupSummary,
} from '../lib/postflop';

interface HandGroupsPanelProps {
  groups: HandGroupSummary[];
  actions: DecodedNodeAction[];
  /** Who is acting, in lower case, for example "the button". */
  player?: string;
}

const PANEL_CLASS =
  'rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 sm:p-4';

export function HandGroupsPanel({ groups, actions, player = 'the player' }: HandGroupsPanelProps) {
  const tokens = actions.map((a) => getPostflopActionToken(a.kind, a.potPct));

  if (groups.length === 0) {
    return (
      <div className={`${PANEL_CLASS} text-sm text-[var(--ink-muted)]`}>
        No hands reach this point.
      </div>
    );
  }

  return (
    <section aria-label="Strategy by hand strength" className={PANEL_CLASS}>
      <h2 className="text-base font-bold text-[var(--ink-primary)]">Strategy by hand strength</h2>
      <p className="mt-0.5 text-xs text-[var(--ink-muted)]">
        What {player} does with each kind of hand, and how many of their hands fall in each kind.
      </p>

      <ul className="mt-3 divide-y divide-[var(--border-hairline)]">
        {groups.map((group) => (
          <li key={group.id} className="py-3 first:pt-1 last:pb-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <h3 className="text-sm font-semibold text-[var(--ink-primary)]">{group.label}</h3>
              <span className="font-mono-num text-xs text-[var(--ink-muted)]">
                {group.rangeSharePct.toFixed(0)}% of their hands
              </span>
            </div>
            <p className="text-xs text-[var(--ink-muted)]">{group.hint}</p>

            <div
              aria-hidden="true"
              className="mt-2 flex h-3.5 w-full overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-raised)]"
            >
              {actions.map((act, idx) => {
                const pct = group.freqs[idx] ?? 0;
                if (pct < 0.5) return null;
                return (
                  <div
                    key={`${group.id}-${act.label}-${idx}`}
                    style={{ width: `${pct}%`, backgroundColor: tokens[idx].bg }}
                  />
                );
              })}
            </div>

            <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {actions.map((act, idx) => {
                const pct = group.freqs[idx] ?? 0;
                if (pct < 2) return null;
                return (
                  <li
                    key={`${group.id}-lbl-${act.label}-${idx}`}
                    className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]"
                  >
                    <span
                      aria-hidden="true"
                      className="h-3 w-3 rounded-xs border border-[var(--border-strong)]"
                      style={{ backgroundColor: tokens[idx].bg }}
                    />
                    <span>{describeActionLabel(act)}</span>
                    <span className="font-mono-num font-semibold">{Math.round(pct)}%</span>
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}
