import type { DecodedDecisionNode } from '@schema/postflop.types';
import {
  buildPlainEnglishPostflopSummary,
  describeActingOrder,
  describeActionLabel,
  seatSubject,
  seatTitle,
} from '../../lib/postflop';
import { actionSwatches, StrategyBar, Swatch } from './StrategyBar';

interface DecisionPanelProps {
  node: DecodedDecisionNode;
  /** Seat name as stored in the data, for example "BTN". */
  actingSeat: string;
  preflopLine: string;
  /** How long the river took to solve in the browser, when this is a river decision. */
  riverSolveMs: number | null;
  onTakeAction: (actionIdx: number) => void;
}

function formatBlinds(tenths: number): string {
  return `${(tenths / 10).toFixed(1)} big blinds`;
}

export function DecisionPanel({
  node,
  actingSeat,
  preflopLine,
  riverSolveMs,
  onTakeAction,
}: DecisionPanelProps) {
  const swatches = actionSwatches(node.actions);
  const freqs = node.actions.map((a) => a.aggFreqPct);
  const hasVisible = node.actions.some((a) => a.aggFreqPct >= 3);

  return (
    <section aria-label="Current decision" className="explore-group">
      <p className="eyebrow">{preflopLine}</p>
      <h2 className="display mt-2 text-[1.375rem] text-[var(--ink-primary)]">
        {seatTitle(actingSeat)} to act
      </h2>
      <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)]">
        {describeActingOrder(node.actingPlayer)} The pot is {formatBlinds(node.pot)}. Each player
        has {formatBlinds(node.remainingStack)} left.
      </p>

      <p className="mt-3 text-[0.9375rem] leading-relaxed text-[var(--ink-primary)]">
        {buildPlainEnglishPostflopSummary(node, seatSubject(actingSeat))}
      </p>

      {riverSolveMs !== null && (
        <p className="mt-3 inline-flex items-center gap-2 text-[0.8125rem] font-medium text-[var(--brand-primary)]">
          <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand-primary)]" />
          This river was solved just now in your browser ({(riverSolveMs / 1000).toFixed(1)} seconds).
        </p>
      )}

      <div className="mt-4">
        <StrategyBar swatches={swatches} freqs={freqs} />
      </div>

      <h3 className="eyebrow mt-5">Tap an action to see what happens next</h3>
      <ul className="mt-2.5 flex flex-col gap-2">
        {node.actions.map((act, idx) => {
          if (act.aggFreqPct < 3 && hasVisible) return null;
          return (
            <li key={`act-${act.label}-${idx}`}>
              <button
                type="button"
                onClick={() => onTakeAction(idx)}
                aria-label={`${describeActionLabel(act)}, ${act.aggFreqPct.toFixed(0)}% of the time`}
                className="action-row focus-ring"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Swatch swatch={swatches[idx]} />
                  <span>{describeActionLabel(act)}</span>
                </span>
                <span className="font-num font-semibold text-[var(--ink-primary)]">
                  {act.aggFreqPct.toFixed(0)}%
                </span>
                <span
                  aria-hidden="true"
                  className="action-row-meter"
                  style={{ width: `${act.aggFreqPct}%`, backgroundColor: swatches[idx].fill }}
                />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
