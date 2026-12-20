import type { DecodedNodeAction } from '@schema/postflop.types';
import { describeActionLabel, getPostflopActionToken } from '../../lib/postflop';

export interface ActionSwatch {
  key: string;
  label: string;
  fill: string;
  isFold: boolean;
  hatch?: boolean;
}

/** One colour key entry per action, in the order the bars draw them. */
export function actionSwatches(actions: DecodedNodeAction[]): ActionSwatch[] {
  return actions.map((act, idx) => ({
    key: `${act.label}-${idx}`,
    label: describeActionLabel(act),
    fill: getPostflopActionToken(act.kind, act.potPct).bg,
    isFold: act.kind === 'Fold',
    hatch: getPostflopActionToken(act.kind, act.potPct).hatch,
  }));
}

interface StrategyBarProps {
  swatches: ActionSwatch[];
  /** How often each action is taken, in percent, in the same order as `swatches`. */
  freqs: readonly number[];
  size?: 'md' | 'sm';
  /** Segments narrower than this many percent are left out. */
  minPct?: number;
}

/**
 * A strategy split as one rounded bar, one segment per action. Decorative: the numbers are
 * always also given as text next to it. Hovering a segment names it.
 */
export function StrategyBar({ swatches, freqs, size = 'md', minPct = 0.5 }: StrategyBarProps) {
  return (
    <div aria-hidden="true" className="strat-bar" data-size={size}>
      {swatches.map((swatch, idx) => {
        const pct = freqs[idx] ?? 0;
        if (pct < minPct) return null;
        return (
          <span
            key={swatch.key}
            className="strat-seg"
            data-fold={swatch.isFold}
            title={`${swatch.label}: ${Math.round(pct)}%`}
            style={{ width: `${pct}%`, backgroundColor: swatch.fill }}
          />
        );
      })}
    </div>
  );
}

export function Swatch({ swatch }: { swatch: ActionSwatch }) {
  return (
    <span
      aria-hidden="true"
      className="strat-swatch"
      data-fold={swatch.isFold}
      style={{ backgroundColor: swatch.fill }}
    />
  );
}

/** The colour key: one swatch and name per action. */
export function ActionKey({ swatches, label }: { swatches: ActionSwatch[]; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-x-4 gap-y-1.5">
      {swatches.map((swatch) => (
        <li
          key={swatch.key}
          className="inline-flex items-center gap-2 text-[0.8125rem] text-[var(--ink-muted)]"
        >
          <Swatch swatch={swatch} />
          <span>{swatch.label}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The percentages under a bar, in the bar's order, each with its colour and (for screen
 * readers and on hover) its action name.
 */
export function StrategyFigures({
  swatches,
  freqs,
  minPct = 2,
  showLabels = false,
  compact = false,
}: {
  swatches: ActionSwatch[];
  freqs: readonly number[];
  minPct?: number;
  /** Prints each action's name beside its number, where no colour key is near. */
  showLabels?: boolean;
  /** Smaller type and tighter gaps, for rows in a narrow panel. */
  compact?: boolean;
}) {
  return (
    <ul className={`flex flex-wrap ${compact ? 'gap-x-3' : 'gap-x-4'} ${showLabels ? 'flex-col gap-y-1.5' : 'gap-y-1'}`}>
      {swatches.map((swatch, idx) => {
        const pct = freqs[idx] ?? 0;
        if (pct < minPct) return null;
        return (
          <li
            key={swatch.key}
            title={swatch.label}
            className={`items-center ${compact ? 'gap-1.5 text-xs' : 'gap-2 text-[0.8125rem]'} text-[var(--ink-primary)] ${
              showLabels ? 'flex' : 'inline-flex'
            }`}
          >
            <Swatch swatch={swatch} />
            <span className={showLabels ? 'flex-1 text-[var(--ink-muted)]' : 'sr-only'}>
              {swatch.label}
            </span>
            <span className="font-num font-medium">{Math.round(pct)}%</span>
          </li>
        );
      })}
    </ul>
  );
}
