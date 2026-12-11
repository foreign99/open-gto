import type { CSSProperties } from 'react';
import type { OpenState } from './charts';

/** Short label for each state, used in legends and screen-reader text. */
export const OPEN_STATE_LABEL: Record<OpenState, string> = {
  always: 'Always raise',
  sometimes: 'Sometimes raise',
  never: 'Fold',
};

export interface OpenStateStyle {
  style: CSSProperties;
  className: string;
}

/** The share drawn for a "sometimes" sample with no hand behind it, as in a legend. */
const SAMPLE_MIX_PCT = 50;
/** A "sometimes" hand is raised at least 5% of the time; below this its red would read as a
    stray edge, so the three-state view draws at least this much. The exact view does not. */
const MIN_MIX_FILL = 10;

/** Draws the cell in two colours (styles/index.css): raise from the left, fold for the rest. */
const OPEN_CELL_CLASS = 'open-cell';

function clampPct(pct: number): number {
  return Math.min(100, Math.max(0, pct));
}

/**
 * A cell filled with the raise colour for `filledPct` of its width and the fold colour for the
 * rest. The share is a CSS property (--cell-fill sets --cell-raise in styles/index.css), so a
 * change of seat slides the fill instead of snapping.
 */
function splitFill(filledPct: number): OpenStateStyle {
  const pct = clampPct(filledPct);
  if (pct === 0) {
    return {
      style: { '--cell-fill': '0%', color: 'var(--open-fold-ink)' } as CSSProperties,
      className: `${OPEN_CELL_CLASS} open-cell-fold`,
    };
  }
  const style: Record<string, string> = { '--cell-fill': `${pct}%`, color: 'var(--open-raise-ink)' };
  // A mixed cell gets the seam between its two colours, which is 0 wide where they are 3:1 apart.
  if (pct < 100) style['--cell-seam'] = 'var(--act-open-seam)';
  return {
    style: style as CSSProperties,
    className: pct === 100 ? `${OPEN_CELL_CLASS} open-cell-full` : OPEN_CELL_CLASS,
  };
}

/**
 * The one shared look for an opening-chart cell, so Learn, the landing preview, the drill and
 * the Quick guide all match. Two colours only: an "always" hand is all red, a folded hand is
 * dark, and a mixed hand is red for the share it is raised. How full the cell is reads without
 * colour. `raisePct` (0 to 100) sets the fill of a "sometimes" hand.
 */
export function openStateStyle(state: OpenState, raisePct = SAMPLE_MIX_PCT): OpenStateStyle {
  if (state === 'always') return splitFill(100);
  if (state === 'never') return splitFill(0);
  return splitFill(Math.max(MIN_MIX_FILL, raisePct));
}

/** The "exact percentages" view: every cell is filled to its exact raise share, 0 to 100. */
export function exactFillStyle(raisePct: number): OpenStateStyle {
  return splitFill(raisePct);
}

/** The share as printed inside a cell in the exact view: "45", or "<1" for a tiny share. */
export function cellPercent(raisePct: number): string {
  if (raisePct > 0 && raisePct < 1) return '<1';
  return String(Math.round(raisePct));
}
