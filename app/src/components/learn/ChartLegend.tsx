import type { OpenState } from '../../lib/charts';
import { exactFillStyle, OPEN_STATE_LABEL, openStateStyle } from '../../lib/open-state-style';
import '../../styles/learn.css';

const STATES: readonly { state: OpenState; note: string; sample: string }[] = [
  { state: 'always', note: 'solid: raise every time, or very nearly', sample: 'AA' },
  { state: 'sometimes', note: 'marked corner: a mix of raising and folding', sample: 'K9o' },
  { state: 'never', note: 'plain: fold every time, or very nearly', sample: '72o' },
];

/** What the three cell looks mean, or what the fill means in the exact view. */
export function ChartLegend({ showExact }: { showExact: boolean }) {
  if (showExact) {
    return (
      <ul aria-label="Legend" className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
        <li className="flex items-center gap-2.5">
          <span
            className="learn-swatch font-mono-num"
            style={{ ...exactFillStyle(40), border: '1px solid var(--border-strong)' }}
            aria-hidden="true"
          >
            40
          </span>
          <span className="text-[var(--ink-muted)]">
            The bar shows how often you raise: full width is always, no bar is never.
          </span>
        </li>
      </ul>
    );
  }
  return (
    <ul aria-label="Legend" className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
      {STATES.map(({ state, note, sample }) => {
        const { style, className } = openStateStyle(state);
        return (
          <li key={state} className="flex items-center gap-2.5">
            <span
              className={`learn-swatch font-mono-num ${className}`}
              style={style}
              aria-hidden="true"
            >
              {sample}
            </span>
            <span>
              <strong className="font-semibold text-[var(--ink-primary)]">
                {OPEN_STATE_LABEL[state]}
              </strong>{' '}
              <span className="text-[var(--ink-muted)]">({note})</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
