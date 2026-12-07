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
 * The raise colour for opening-chart cells: the action palette's raise colour, deepened a
 * little so the light cell text keeps 4.5:1 on it. Light text sits on every cell so one ink
 * works whether a cell is full, split or empty.
 */
export const OPEN_RAISE_FILL = 'color-mix(in srgb, var(--action-raise-mid) 80%, var(--bg-canvas))';

const OPEN_INK = 'var(--ink-primary)';
const FOLD_EDGE = '1px solid var(--cell-edge)';

/**
 * The one shared look for an opening-chart cell in its three-state view, so Learn, the
 * landing preview and the drill reveal all match. The states differ by shape, not only by
 * colour: always is a solid fill, sometimes is a dark cell with a raise-coloured frame and a
 * faint tint, and never is a plain dark cell.
 */
export function openStateStyle(state: OpenState): OpenStateStyle {
  if (state === 'always') {
    return { style: { background: OPEN_RAISE_FILL, color: OPEN_INK }, className: '' };
  }
  if (state === 'sometimes') {
    return {
      style: {
        background: 'color-mix(in srgb, var(--action-raise-mid) 28%, var(--action-fold))',
        boxShadow: 'inset 0 0 0 2px var(--action-raise-mid)',
        color: OPEN_INK,
      },
      className: '',
    };
  }
  return {
    style: { background: 'var(--action-fold)', border: FOLD_EDGE, color: 'var(--action-fold-ink)' },
    className: '',
  };
}

/**
 * The cell look for the "exact percentages" view: the raise share fills the cell from the
 * bottom, so a 40% hand is filled 40% of the way up. `raisePct` is 0 to 100.
 */
export function exactFillStyle(raisePct: number): CSSProperties {
  const pct = Math.min(100, Math.max(0, raisePct));
  return {
    background: `linear-gradient(to top, ${OPEN_RAISE_FILL} ${pct}%, var(--action-fold) ${pct}%)`,
    border: FOLD_EDGE,
    color: OPEN_INK,
  };
}
