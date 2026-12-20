import type { HandFrequencies } from '@schema/preflop.types';
import type { VsRaiseAction } from '@schema/vs-raise.types';
import { STORAGE_PREFIX } from './brand';
import { readItem, writeItem } from './safe-storage';

/**
 * How the Learn charts draw a hand. Simplified: one solid colour, the action played most.
 * Mixed: every action the solve uses, split across the cell by its share.
 */
export type ChartStyle = 'simplified' | 'mixed';

/** What a visitor who has not chosen sees. */
export const DEFAULT_CHART_STYLE: ChartStyle = 'simplified';

/** localStorage key of the choice. Versioned, so a later change of meaning can start fresh. */
export const CHART_STYLE_KEY = `${STORAGE_PREFIX}.chartStyle.v1`;

/** The line near the switch that says what Simplified shows. */
export const SIMPLIFIED_LINE = 'Each hand shows its most played action. Switch to Mixed for the exact split.';

/** The line under the chart that says what Mixed shows. */
export const MIXED_LINE = 'Each hand is split by how often the solver takes each action.';

/** The line under the chart for a style, or null in the EV view, which has its own key. */
export function chartLine(style: ChartStyle, view: 'strategy' | 'ev'): string | null {
  if (view === 'ev') return null;
  return style === 'simplified' ? SIMPLIFIED_LINE : MIXED_LINE;
}

/** Stored text to a style. Anything else, including nothing, is the default. */
export function parseChartStyle(raw: string | null): ChartStyle {
  return raw === 'mixed' || raw === 'simplified' ? raw : DEFAULT_CHART_STYLE;
}

export function loadChartStyle(): ChartStyle {
  return parseChartStyle(readItem('local', CHART_STYLE_KEY));
}

export function saveChartStyle(style: ChartStyle): void {
  writeItem('local', CHART_STYLE_KEY, style);
}

/** From least to most aggressive. A tie between actions goes to the earlier one. */
const LEAST_AGGRESSIVE_FIRST: readonly VsRaiseAction[] = ['fold', 'call', 'raise', 'allin'];

/**
 * The action with the highest share. Shares are percentages; a missing action counts as 0.
 * Ties go to the less aggressive action: fold, then call, then raise, then all-in. Returns null
 * when no action has any share (a hand outside the range).
 */
export function mostPlayedAction(shares: Partial<Record<VsRaiseAction, number>>): VsRaiseAction | null {
  let best: VsRaiseAction | null = null;
  let bestShare = 0;
  for (const action of LEAST_AGGRESSIVE_FIRST) {
    const share = shares[action] ?? 0;
    if (share > bestShare) {
      best = action;
      bestShare = share;
    }
  }
  return best;
}

/** The most played action of an opening-chart hand. A hand with no stored share folds. */
export function mostPlayedOpening(frequencies: HandFrequencies): VsRaiseAction {
  return (
    mostPlayedAction({
      fold: frequencies.fold,
      call: frequencies.call,
      raise: frequencies.raise,
      allin: frequencies.allin,
    }) ?? 'fold'
  );
}
