import type { OpenState } from '../../lib/charts';
import { OPEN_STATE_LABEL } from '../../lib/open-state-style';
import '../../styles/learn.css';

const STATES: readonly { state: OpenState; detail?: string }[] = [
  { state: 'always' },
  { state: 'sometimes', detail: 'red shows how often' },
  { state: 'never' },
];

/** The three cell looks in words, for the notes under the chart. */
export const CHART_STATE_HELP =
  'Red cells are raised every time or very nearly and dark cells are folded. A cell that is part red is a mix: the red part shows how often you raise it.';

/** A small square in the look of a chart cell: all red, part red or dark. */
export function StateSwatch({ state }: { state: OpenState }) {
  return <i className="learn-swatch" data-state={state} aria-hidden="true" />;
}

/** What the three cell looks mean, or what the fill and number mean in the exact view. */
export function ChartLegend({ showExact }: { showExact: boolean }) {
  if (showExact) {
    return (
      <ul aria-label="Legend" className="learn-legend">
        <li>
          <StateSwatch state="sometimes" />
          The red part of each cell, and its number, show how often you raise that hand.
        </li>
      </ul>
    );
  }
  return (
    <ul aria-label="Legend" className="learn-legend">
      {STATES.map(({ state, detail }) => (
        <li key={state}>
          <StateSwatch state={state} />
          <span>
            {OPEN_STATE_LABEL[state]}
            {detail && `, ${detail}`}
          </span>
        </li>
      ))}
    </ul>
  );
}
