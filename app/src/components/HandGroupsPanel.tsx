import type { DecodedNodeAction } from '@schema/postflop.types';
import type { HandGroupSummary } from '../lib/postflop';
import {
  ActionKey,
  actionSwatches,
  StrategyBar,
  StrategyFigures,
} from './explore/StrategyBar';

interface HandGroupsPanelProps {
  groups: HandGroupSummary[];
  actions: DecodedNodeAction[];
  /** Who is acting, in lower case, for example "the button". */
  player?: string;
}

export function HandGroupsPanel({ groups, actions, player = 'the player' }: HandGroupsPanelProps) {
  const swatches = actionSwatches(actions);

  if (groups.length === 0) {
    return <div className="panel p-5 text-sm text-[var(--ink-muted)]">No hands reach this point.</div>;
  }

  return (
    <section aria-label="Strategy by hand strength" className="panel">
      <header className="flex flex-col gap-4 px-5 pt-5 pb-4 sm:px-6 sm:pt-6">
        <div>
          <h2 className="display text-[1.375rem] text-[var(--ink-primary)]">
            Strategy by hand strength
          </h2>
          <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
            What {player} does with each kind of hand, and how many of their hands fall in each
            kind.
          </p>
        </div>
        <ActionKey swatches={swatches} label="Colour key" />
      </header>

      <ul className="border-t border-[var(--border-hairline)] px-5 sm:px-6">
        {groups.map((group) => (
          <li
            key={group.id}
            className="grid gap-x-6 gap-y-2.5 border-b border-[var(--border-hairline)] py-4 last:border-b-0 md:grid-cols-[minmax(9rem,13rem)_minmax(0,1fr)]"
          >
            <div className="flex items-baseline justify-between gap-3 md:block">
              <div>
                <h3 className="text-sm font-semibold tracking-[-0.01em] text-[var(--ink-primary)]">
                  {group.label}
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--ink-muted)]">{group.hint}</p>
              </div>
              <p className="shrink-0 text-xs text-[var(--ink-muted)] md:mt-1.5">
                <span className="font-num text-[0.8125rem] font-semibold text-[var(--ink-primary)]">
                  {group.rangeSharePct.toFixed(0)}%
                </span>{' '}
                of their hands
              </p>
            </div>

            <div className="flex min-w-0 flex-col justify-center gap-2.5">
              <StrategyBar swatches={swatches} freqs={group.freqs} />
              <StrategyFigures swatches={swatches} freqs={group.freqs} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
