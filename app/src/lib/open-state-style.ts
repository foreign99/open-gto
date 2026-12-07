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
 * The one shared look for an opening-chart cell in its three-state view, so Learn, the
 * landing preview and the drill reveal all match. The states differ by shape as well as
 * colour: a full fill, a half fill, and no fill.
 */
export function openStateStyle(state: OpenState): OpenStateStyle {
  if (state === 'always') {
    return {
      style: { background: 'var(--action-raise-mid)', color: 'var(--action-raise-mid-ink)' },
      className: '',
    };
  }
  if (state === 'sometimes') {
    return {
      style: {
        background:
          'linear-gradient(90deg, var(--action-raise-mid) 0 50%, var(--action-fold) 50% 100%)',
        color: 'var(--ink-primary)',
      },
      className: 'cell-text-shadow',
    };
  }
  return {
    style: { background: 'var(--action-fold)', color: 'var(--action-fold-ink)' },
    className: '',
  };
}
