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

/** The chart has its own three colours (styles/index.css), separate from the page accent. */
const RAISE_FILL = 'var(--open-raise)';
const FOLD_FILL = 'var(--open-fold)';
const FOLD_EDGE = '1px solid var(--open-fold-edge)';
/** Adds the corner that marks a "sometimes" cell (see styles/index.css). */
const SOMETIMES_CLASS = 'open-sometimes';

/**
 * The one shared look for an opening-chart cell in its three-state view, so Learn, the
 * landing preview and the drill reveal all match. Each state has its own colour, and
 * "sometimes" also carries a corner mark, so the states do not depend on colour alone.
 */
export function openStateStyle(state: OpenState): OpenStateStyle {
  if (state === 'always') {
    return { style: { background: RAISE_FILL, color: 'var(--open-raise-ink)' }, className: '' };
  }
  if (state === 'sometimes') {
    return {
      style: { background: 'var(--open-mixed)', color: 'var(--open-mixed-ink)' },
      className: SOMETIMES_CLASS,
    };
  }
  return {
    style: { background: FOLD_FILL, border: FOLD_EDGE, color: 'var(--open-fold-ink)' },
    className: '',
  };
}

/**
 * The cell look for the "exact percentages" view: a bar in the raise colour along the bottom
 * edge whose width is the raise share, so a 40% hand has a bar 40% of the cell wide. The
 * label stays on the fold colour. `raisePct` is 0 to 100.
 */
export function exactFillStyle(raisePct: number): CSSProperties {
  const pct = Math.min(100, Math.max(0, raisePct));
  return {
    background: `linear-gradient(to right, ${RAISE_FILL} ${pct}%, transparent ${pct}%) bottom / 100% 22% no-repeat, ${FOLD_FILL}`,
    border: FOLD_EDGE,
    color: 'var(--ink-primary)',
  };
}
