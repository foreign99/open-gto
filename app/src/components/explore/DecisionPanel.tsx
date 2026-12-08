import type { DecodedDecisionNode } from '@schema/postflop.types';
import { cardToDisplay } from '@schema/postflop-chunk';
import {
  buildPlainEnglishPostflopSummary,
  describeActingOrder,
  describeActionLabel,
  getPostflopActionToken,
  seatSubject,
  seatTitle,
} from '../../lib/postflop';
import { PANEL } from './cardStyle';

interface DecisionPanelProps {
  node: DecodedDecisionNode;
  board: number[];
  /** Seat name as stored in the data, for example "BTN". */
  actingSeat: string;
  preflopLine: string;
  /** How long the river took to solve in the browser, when this is a river decision. */
  riverSolveMs: number | null;
  onTakeAction: (actionIdx: number) => void;
}

function formatBoard(board: number[]): string {
  const flop = [...board.slice(0, 3)].sort((a, b) => b - a);
  return [...flop, ...board.slice(3)].map(cardToDisplay).join(' ');
}

function formatBlinds(tenths: number): string {
  return `${(tenths / 10).toFixed(1)} big blinds`;
}

export function DecisionPanel({
  node,
  board,
  actingSeat,
  preflopLine,
  riverSolveMs,
  onTakeAction,
}: DecisionPanelProps) {
  const tokens = node.actions.map((a) => getPostflopActionToken(a.kind, a.potPct));
  const hasVisible = node.actions.some((a) => a.aggFreqPct >= 3);

  return (
    <section aria-label="Current decision" className={PANEL}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--brand-primary)]">{preflopLine}</span>
        <span className="font-mono-num rounded bg-[var(--bg-raised)] px-2 py-0.5 text-sm font-bold text-[var(--ink-primary)]">
          {formatBoard(board)}
        </span>
      </div>

      <h2 className="mt-2 text-base font-bold text-[var(--ink-primary)]">
        {seatTitle(actingSeat)} to act
      </h2>
      <p className="text-xs text-[var(--ink-muted)]">
        {describeActingOrder(node.actingPlayer)} The pot is {formatBlinds(node.pot)}. Each player
        has {formatBlinds(node.remainingStack)} left.
      </p>

      <p className="mt-2 text-sm leading-relaxed text-[var(--ink-primary)]">
        {buildPlainEnglishPostflopSummary(node, seatSubject(actingSeat))}
      </p>

      {riverSolveMs !== null && (
        <p className="mt-2 rounded-md bg-[var(--brand-soft)] px-2 py-1 text-xs font-semibold text-[var(--brand-primary)]">
          This river was solved just now in your browser ({(riverSolveMs / 1000).toFixed(1)} seconds).
        </p>
      )}

      <div
        aria-hidden="true"
        className="mt-3 flex h-3 w-full overflow-hidden rounded-full border border-[var(--border-strong)] bg-[var(--bg-raised)]"
      >
        {node.actions.map((act, idx) => (
          <div
            key={`bar-${act.label}-${idx}`}
            style={{ width: `${act.aggFreqPct}%`, backgroundColor: tokens[idx].bg }}
          />
        ))}
      </div>

      <h3 className="mt-3 text-xs font-semibold text-[var(--ink-muted)]">
        Tap an action to see what happens next
      </h3>
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {node.actions.map((act, idx) => {
          if (act.aggFreqPct < 3 && hasVisible) return null;
          return (
            <li key={`act-${act.label}-${idx}`}>
              <button
                type="button"
                onClick={() => onTakeAction(idx)}
                aria-label={`${describeActionLabel(act)}, ${act.aggFreqPct.toFixed(0)}% of the time`}
                className="focus-ring flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2 text-left text-sm font-semibold text-[var(--ink-primary)] transition-colors hover:bg-[var(--bg-raised)]"
              >
                <span className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 rounded-xs border border-[var(--border-strong)]"
                    style={{ backgroundColor: tokens[idx].bg }}
                  />
                  <span>{describeActionLabel(act)}</span>
                </span>
                <span className="font-mono-num text-[var(--ink-muted)]">
                  {act.aggFreqPct.toFixed(0)}%
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
