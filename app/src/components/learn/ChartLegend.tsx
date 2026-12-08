import type { OpenState } from '../../lib/charts';
import { exactFillStyle, OPEN_STATE_LABEL, openStateStyle } from '../../lib/open-state-style';
import '../../styles/learn.css';

const STATES: readonly { state: OpenState; sample: string; detail?: string }[] = [
  { state: 'always', sample: 'AA' },
  { state: 'sometimes', sample: 'K9o', detail: 'the red part is how often' },
  { state: 'never', sample: '72o' },
];

const LIST_CLASS = 'm-0 flex list-none flex-wrap items-center gap-x-5 gap-y-2 p-0 text-sm';

/** The three cell looks in words, for the line under the chart. */
export const CHART_STATE_HELP =
  'Red cells are raised every time or very nearly and dark cells are folded. A cell that is part red is a mix: the red part shows how often you raise it.';

/** What the three cell looks mean, or what the fill and number mean in the exact view. */
export function ChartLegend({ showExact }: { showExact: boolean }) {
  if (showExact) {
    const exactFill = exactFillStyle(40);
    return (
      <ul aria-label="Legend" className={LIST_CLASS}>
        <li className="flex items-center gap-2.5">
          <span
            className={`learn-swatch font-mono-num ${exactFill.className}`}
            style={exactFill.style}
            aria-hidden="true"
          >
            40
          </span>
          <span className="text-[var(--ink-muted)]">
            The red part of each cell, and its number, show how often you raise that hand.
          </span>
        </li>
      </ul>
    );
  }
  return (
    <ul aria-label="Legend" className={LIST_CLASS}>
      {STATES.map(({ state, sample, detail }) => {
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
            <span className="font-semibold text-[var(--ink-primary)]">
              {OPEN_STATE_LABEL[state]}
              {detail && <span className="font-normal text-[var(--ink-muted)]">, {detail}</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
