import type { OpenState } from '../../lib/charts';
import type { ChartStyle } from '../../lib/chart-style';
import { closeDecisionText } from '../../lib/close-mark';
import { OPEN_STATE_LABEL } from '../../lib/open-state-style';
import '../../styles/learn.css';

const STATES: readonly { state: OpenState; detail?: string }[] = [
  { state: 'always' },
  { state: 'sometimes', detail: 'red shows how often' },
  { state: 'never' },
];

/** The three cell looks in words, for the notes under the chart. */
export const CHART_STATE_HELP =
  'Red cells are raised every time or very nearly and blue cells are folded. A cell that is part red is a mix: the red part shows how often you raise it.';

/** The same help for the Simplified view, where every cell is one solid colour. */
export const SIMPLIFIED_STATE_HELP =
  'Red cells are raised and blue cells are folded. Each cell shows the action you play most with that hand.';

/** The help line that matches the view on screen. */
export function chartStateHelp(style: ChartStyle): string {
  return style === 'simplified' ? SIMPLIFIED_STATE_HELP : CHART_STATE_HELP;
}

/** What the dot in a corner of a cell means, for the notes under the chart. */
export const CLOSE_MARK_HELP =
  'A small white dot in the corner of a cell marks a close decision: raising and folding are worth almost the same, so either choice is fine.';

/** A small square in the look of a chart cell: all red, part red or dark. */
export function StateSwatch({ state }: { state: OpenState }) {
  return <i className="learn-swatch" data-state={state} aria-hidden="true" />;
}

/** The close mark drawn small, as it is in a cell. */
export function CloseSwatch() {
  return (
    <i className="learn-swatch learn-close-swatch" aria-hidden="true">
      <span className="hand-grid-close" />
    </i>
  );
}

/** Says what the dot means. Shown with any chart that has the mark on it. */
export function CloseLegend({ thresholdBb }: { thresholdBb: number }) {
  return (
    <ul aria-label="Close decision key" className="learn-legend learn-close-legend">
      <li>
        <CloseSwatch />
        <span>{closeDecisionText(thresholdBb)}</span>
      </li>
    </ul>
  );
}

/** What the three cell looks mean, or what the fill and number mean in the exact view. */
export function ChartLegend({ showExact, chartStyle = 'mixed' }: { showExact: boolean; chartStyle?: ChartStyle }) {
  if (chartStyle === 'simplified') {
    return (
      <ul aria-label="Legend" className="learn-legend">
        <li>
          <StateSwatch state="always" />
          <span>Raise</span>
        </li>
        <li>
          <StateSwatch state="never" />
          <span>Fold</span>
        </li>
      </ul>
    );
  }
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
