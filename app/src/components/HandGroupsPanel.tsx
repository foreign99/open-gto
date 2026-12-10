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
    <section aria-label="Strategy by hand strength" className="panel hg-panel">
      <header className="hg-head">
        <h2 className="display hg-title">Strategy by hand strength</h2>
        <p className="hg-lede">
          What {player} does with each kind of hand, and how many of their hands fall in each kind.
        </p>
        <ActionKey swatches={swatches} label="Colour key" />
      </header>

      <ul className="hg-list">
        {groups.map((group) => (
          <li key={group.id} className="hg-row">
            <h3 className="hg-name">{group.label}</h3>
            <p className="hg-share">
              <span className="font-num">{group.rangeSharePct.toFixed(0)}%</span>
              <span className="sr-only"> of their hands</span>
            </p>
            <div className="hg-bar">
              <StrategyBar swatches={swatches} freqs={group.freqs} size="sm" />
            </div>
            <div className="hg-figures">
              <StrategyFigures swatches={swatches} freqs={group.freqs} compact />
            </div>
          </li>
        ))}
      </ul>

      <details className="hg-means">
        <summary className="focus-ring">What the groups mean</summary>
        <dl>
          {groups.map((group) => (
            <div key={group.id}>
              <dt>{group.label}</dt>
              <dd>{group.hint}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  );
}
