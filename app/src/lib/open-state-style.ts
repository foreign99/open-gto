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

/**
 * The raise colour for opening-chart cells: the champagne accent, with its paired dark ink.
 */
export const OPEN_RAISE_FILL = 'var(--brand-primary)';

const RAISE_INK = 'var(--brand-ink)';
const LIGHT_INK = 'var(--ink-primary)';
const FOLD_EDGE = '1px solid var(--cell-edge)';
/** Adds the champagne corner that marks a "sometimes" cell (see styles/index.css). */
export const SOMETIMES_CLASS = 'open-sometimes';

/**
 * The one shared look for an opening-chart cell in its three-state view, so Learn, the
 * landing preview and the drill reveal all match. The states differ by shape, not only by
 * colour: always is a solid champagne fill, sometimes is a half-tone cell with a champagne
 * corner, and never is a plain dark cell.
 */
export function openStateStyle(state: OpenState): OpenStateStyle {
  if (state === 'always') {
    return { style: { background: OPEN_RAISE_FILL, color: RAISE_INK }, className: '' };
  }
  if (state === 'sometimes') {
    return {
      style: { background: 'var(--open-mixed)', color: LIGHT_INK },
      className: SOMETIMES_CLASS,
    };
  }
  return {
    style: { background: 'var(--action-fold)', border: FOLD_EDGE, color: 'var(--action-fold-ink)' },
    className: '',
  };
}

/**
 * The cell look for the "exact percentages" view: a champagne bar along the bottom edge whose
 * width is the raise share, so a 40% hand has a bar 40% of the cell wide. The label stays on
 * the dark part of the cell. `raisePct` is 0 to 100.
 */
export function exactFillStyle(raisePct: number): CSSProperties {
  const pct = Math.min(100, Math.max(0, raisePct));
  return {
    background: `linear-gradient(to right, ${OPEN_RAISE_FILL} ${pct}%, transparent ${pct}%) bottom / 100% 22% no-repeat, var(--action-fold)`,
    border: FOLD_EDGE,
    color: LIGHT_INK,
  };
}
