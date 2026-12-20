import { chartLine, type ChartStyle } from '../../lib/chart-style';
import { closeThresholdOf, hasCloseHands } from '../../lib/close-mark';
import { EV_LEGEND_TEXT, evRampCss, openingHandEv, type EvMap } from '../../lib/ev-view';
import type { PlayChartRef } from '../../lib/hand-play';
import { NOT_IN_RANGE_DETAIL, NOT_IN_RANGE_LABEL } from '../../lib/vs-raise-labels';
import { PreflopMatrix } from '../PreflopMatrix';
import { VsRaiseGrid } from '../vsraise/VsRaiseGrid';

export const CHART_HELP =
  'Each cell is a starting hand. Simplified shows the action played most with the hand. Mixed splits the cell by how often each action is played. EV puts the value of the hand in big blinds in the corner of the cell.';

/** The value of every hand of a chart, for the EV switch and the color ramp. */
export function chartEvCells(ref: PlayChartRef): EvMap[] {
  if (ref.kind === 'vs-raise') return Object.values(ref.chart.hands).map((cell) => cell.evBb);
  return Object.values(ref.chart.hands).map(openingHandEv);
}

/** The line under the grid: what the colors mean, plus the note on grey cells when the chart has any. */
export function chartLegend(ref: PlayChartRef, evShown: boolean, chartStyle: ChartStyle) {
  const grey =
    ref.kind === 'vs-raise' && Object.values(ref.chart.hands).some((cell) => !cell.inRange) ? (
      <span className="of-legend-grey">
        <b>{NOT_IN_RANGE_LABEL}.</b> {NOT_IN_RANGE_DETAIL}
      </span>
    ) : null;
  if (evShown) {
    return (
      <p>
        <i className="of-ev-ramp" style={{ background: evRampCss() }} aria-hidden="true" />
        {EV_LEGEND_TEXT} {grey}
      </p>
    );
  }
  return (
    <p>
      {chartLine(chartStyle, 'strategy')} {grey}
    </p>
  );
}

interface ChartGridProps {
  chartRef: PlayChartRef;
  chartStyle: ChartStyle;
  evShown: boolean;
  evMax: number;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
  isDimmed?: (hand: string) => boolean;
}

/** The 13 by 13 grid of a preflop chart, in the one size and place every screen uses. */
export function ChartGrid({ chartRef, chartStyle, evShown, evMax, selectedHand, onSelectHand, isDimmed }: ChartGridProps) {
  if (chartRef.kind === 'open') {
    return (
      <PreflopMatrix
        hands={chartRef.chart.hands}
        showExact={false}
        selectedHand={selectedHand}
        opensDialog={false}
        onSelectHand={(hand) => onSelectHand(hand)}
        selectsOnFocus
        chartStyle={chartStyle}
        evView={evShown ? { max: evMax } : undefined}
        closeThresholdBb={hasCloseHands(chartRef.chart.hands) ? closeThresholdOf(chartRef.chart) : undefined}
        isDimmed={isDimmed}
      />
    );
  }
  return (
    <VsRaiseGrid
      chart={chartRef.chart}
      selectedHand={selectedHand}
      onSelectHand={(hand) => onSelectHand(hand)}
      chartStyle={chartStyle}
      evView={evShown ? { max: evMax, decimals: 1 } : undefined}
      isDimmed={isDimmed}
    />
  );
}
