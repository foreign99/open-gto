import type { OpenState } from '../../lib/charts';
import { exactFillStyle, OPEN_STATE_LABEL, openStateStyle } from '../../lib/open-state-style';
import '../../styles/learn.css';

const STATES: readonly { state: OpenState; sample: string }[] = [
  { state: 'always', sample: 'AA' },
  { state: 'sometimes', sample: 'K9o' },
  { state: 'never', sample: '72o' },
];

const LIST_CLASS = 'm-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-sm';

/** The three cell looks in words, for the line under the chart. */
export const CHART_STATE_HELP =
  'Red cells are raised every time or very nearly, gold cells with a marked corner are a mix of raising and folding, and dark cells are folded.';

/** What the three cell looks mean, or what the bar means in the exact view. */
export function ChartLegend({ showExact }: { showExact: boolean }) {
  if (showExact) {
    return (
      <ul aria-label="Legend" className={LIST_CLASS}>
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
    <ul aria-label="Legend" className={LIST_CLASS}>
      {STATES.map(({ state, sample }) => {
        const { style, className } = openStateStyle(state);
        return (
          <li key={state} className="flex items-center gap-2">
            <span
              className={`learn-swatch font-mono-num ${className}`}
              style={style}
              aria-hidden="true"
            >
              {sample}
            </span>
            <span className="font-semibold text-[var(--ink-primary)]">{OPEN_STATE_LABEL[state]}</span>
          </li>
        );
      })}
    </ul>
  );
}
