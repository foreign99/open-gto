import type { DecodedNodeAction } from '@schema/postflop.types';
import {
  describeActionLabel,
  getPostflopActionToken,
  SIMPLIFIED_BUCKET_TOKENS,
} from '../../lib/postflop';
import { PANEL } from './cardStyle';
import { ActionKey } from './StrategyBar';

interface GridLegendProps {
  actions: DecodedNodeAction[];
  isSimplified: boolean;
  showGuides: boolean;
}

export interface Swatch {
  key: string;
  label: string;
  fill: string;
  isFold: boolean;
  hatch?: boolean;
}

const SIMPLIFIED_NOTES: Record<keyof typeof SIMPLIFIED_BUCKET_TOKENS, string> = {
  fold: 'Fold',
  'check-call': 'Check or call',
  'bet-small': 'Bet small (up to 40% of the pot)',
  'bet-mid': 'Bet medium (41% to the full pot)',
  'bet-big': 'Bet big (more than the pot, or all in)',
};

export function colourKey(actions: DecodedNodeAction[], isSimplified: boolean): Swatch[] {
  const used = actions.filter((a) => a.aggFreqPct >= 1);
  if (!isSimplified) {
    return used.map((a, idx) => ({
      key: `${a.label}-${idx}`,
      label: describeActionLabel(a),
      fill: getPostflopActionToken(a.kind, a.potPct).bg,
      isFold: a.kind === 'Fold',
    }));
  }
  const seen = new Set<keyof typeof SIMPLIFIED_BUCKET_TOKENS>();
  for (const a of used) seen.add(getPostflopActionToken(a.kind, a.potPct).simplifiedGroup);
  return (Object.keys(SIMPLIFIED_BUCKET_TOKENS) as Array<keyof typeof SIMPLIFIED_BUCKET_TOKENS>)
    .filter((group) => seen.has(group))
    .map((group) => ({
      key: group,
      label: SIMPLIFIED_NOTES[group],
      fill: SIMPLIFIED_BUCKET_TOKENS[group].bg,
      isFold: group === 'fold',
    }));
}

const SAMPLE = 'inline-block h-6 w-6 shrink-0 rounded-[4px] shadow-[inset_0_0_0_1px_var(--cell-edge)]';

function SplitSample({ swatches }: { swatches: Swatch[] }) {
  const fills = swatches.slice(0, 2).map((s) => s.fill);
  const left = fills[0] ?? 'var(--action-call)';
  const right = fills[1] ?? 'var(--action-raise-small)';
  return (
    <span
      aria-hidden="true"
      className={SAMPLE}
      style={{ background: `linear-gradient(90deg, ${left} 0% 60%, ${right} 60% 100%)` }}
    />
  );
}

function DotSample({ fill }: { fill: string }) {
  return (
    <span
      aria-hidden="true"
      className={`relative ${SAMPLE}`}
      style={{ backgroundColor: fill }}
    >
      <span className="absolute top-[3px] right-[3px] h-[5px] w-[5px] rounded-full bg-[var(--ink-primary)]" />
    </span>
  );
}

export function GridLegend({ actions, isSimplified, showGuides }: GridLegendProps) {
  const swatches = colourKey(actions, isSimplified);
  const first = swatches[0]?.fill ?? 'var(--action-call)';

  return (
    <section aria-label="How to read the grid" className={PANEL}>
      <h2 className="display text-lg text-[var(--ink-primary)]">How to read the grid</h2>

      <h3 className="mt-3 text-[0.8125rem] text-[var(--ink-muted)]">
        What the colors mean (check or call, then bigger and bigger bets)
      </h3>
      <div className="mt-3">
        <ActionKey swatches={swatches} label="Color key" />
      </div>

      <ul className="mt-5 grid gap-x-8 gap-y-3.5 border-t border-[var(--border-hairline)] pt-5 text-[0.8125rem] leading-relaxed text-[var(--ink-muted)] sm:grid-cols-2">
        <li className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="h-6 w-6 shrink-0 rounded-[4px] shadow-[inset_0_1px_0_rgb(255_255_255/0.16)]"
            style={{ backgroundColor: first }}
          />
          <span>
            <strong className="font-semibold text-[var(--ink-primary)]">Lit cell:</strong> the player can hold this hand here. The color shows what
            they do with it.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="h-6 w-6 shrink-0 rounded-[4px] bg-[var(--matrix-oor-bg)] shadow-[inset_0_0_0_1px_var(--matrix-oor-edge)]"
          />
          <span>
            <strong className="font-semibold text-[var(--ink-primary)]">Dimmed cell:</strong> the player would not be holding this hand in this
            situation.
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          {isSimplified ? <DotSample fill={first} /> : <SplitSample swatches={swatches} />}
          <span>
            {isSimplified ? (
              <>
                <strong className="font-semibold text-[var(--ink-primary)]">Dot in the corner:</strong> this hand mixes actions. The color shows the
                most common one. Tap the hand for the full split.
              </>
            ) : (
              <>
                <strong className="font-semibold text-[var(--ink-primary)]">Split cell:</strong> this hand mixes actions. Each color&rsquo;s share of
                the width is how often that action is used.
              </>
            )}
          </span>
        </li>
        <li className="flex items-start gap-2.5">
          <span
            aria-hidden="true"
            className="relative inline-block h-6 w-6 shrink-0 overflow-hidden rounded-[4px] bg-[var(--bg-raised)] shadow-[inset_0_0_0_1px_var(--cell-edge)]"
          >
            <span className="absolute right-0 bottom-0 left-0 h-[3px] bg-[var(--bg-canvas)]">
              <span className="block h-full w-2/3 bg-[var(--ink-primary)]" />
            </span>
          </span>
          <span>
            <strong className="font-semibold text-[var(--ink-primary)]">Thin bar along the bottom:</strong> how often the player reaches this spot with
            this hand. A full bar means every suit version of the hand is still in.
          </span>
        </li>
        {showGuides && (
          <li className="flex items-start gap-2.5 sm:col-span-2">
            <span
              aria-hidden="true"
              className="diag-mark relative inline-block h-6 w-6 shrink-0 rounded-[4px] bg-[var(--bg-raised)] text-[var(--ink-primary)] shadow-[inset_0_0_0_1px_var(--cell-edge)]"
            />
            <span>
              <strong className="font-semibold text-[var(--ink-primary)]">Mark in the corner of a cell:</strong> a pair, such as 77. Pairs run down the
              diagonal. Hands above it are suited, hands below it are offsuit.
            </span>
          </li>
        )}
      </ul>
    </section>
  );
}
