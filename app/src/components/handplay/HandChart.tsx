import type { TableFormat } from '@schema/preflop.types';
import type { CSSProperties } from 'react';
import type { ChartStyle } from '../../lib/chart-style';
import { reportForAnySituation } from '../../lib/chart-report';
import { closeThresholdOf, hasCloseHands } from '../../lib/close-mark';
import { canDrillChart } from '../../lib/drill-spot';
import type { ChartView } from '../../lib/ev-view';
import { chartTotals, type PlayNode } from '../../lib/hand-play';
import { formatShare } from '../../lib/vs-raise-labels';
import { ChartReport } from '../ChartReport';
import { PreflopMatrix } from '../PreflopMatrix';
import { ChartStyleLine, EvViewToggle } from '../preflop/EvViewToggle';
import { DrillLink } from '../spotdrill/DrillLink';
import { ReviewNote } from '../vsraise/ReviewNote';
import { VsRaiseGrid } from '../vsraise/VsRaiseGrid';
import '../../styles/hand-play.css';
import '../../styles/table.css';

interface HandChartProps {
  node: PlayNode;
  format: TableFormat;
  openSizeBb: number;
  view: ChartView;
  onView: (view: ChartView) => void;
  hasEv: boolean;
  evMax: number;
  chartStyle: ChartStyle;
  onChartStyle: (style: ChartStyle) => void;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
  isDimmed?: (hand: string) => boolean;
}

/** The chart for the seat to act: title, Strategy/EV and Simplified/Mixed switches, review note, totals bar, and grid. */
export function HandChart({
  node,
  format,
  openSizeBb,
  view,
  onView,
  hasEv,
  evMax,
  chartStyle,
  onChartStyle,
  selectedHand,
  onSelectHand,
  isDimmed,
}: HandChartProps) {
  const totals = chartTotals(node.ref);
  const shown = node.options.filter((o) => o.pct > 0);
  const sum = shown.reduce((n, o) => n + o.pct, 0) || 1;
  const evShown = hasEv && view === 'ev';
  return (
    <section aria-labelledby="hp-chart-heading" className="hp-panel hp-chart">
      <div className="hp-head">
        <h2 id="hp-chart-heading" className="hp-h">
          {node.title}
        </h2>
        <div className="hp-chart-actions">
          {canDrillChart(node.ref) && <DrillLink chartId={node.ref.chart.id} />}
          <ChartReport
            buildReport={() =>
              reportForAnySituation({
                format,
                openSizeBb,
                heading: node.title,
                hand: selectedHand,
                url: window.location.href,
              })
            }
          />
        </div>
      </div>
      <div className="hp-chart-bar">
        <EvViewToggle view={view} onChange={onView} available={hasEv} chartStyle={chartStyle} onChartStyle={onChartStyle} />
        <ChartStyleLine chartStyle={chartStyle} view={evShown ? 'ev' : 'strategy'} />
        {node.ref.kind === 'vs-raise' && <ReviewNote />}
      </div>
      {!evShown && (
        <div className="hp-totals">
          <div className="vr-totals-bar" aria-hidden="true">
            {shown.map((o) => (
              <i
                key={o.action}
                className="vr-fill"
                data-action={o.action}
                style={{ flexBasis: `${(totals[o.action] / sum) * 100}%` } as CSSProperties}
              />
            ))}
          </div>
          <ul aria-label="Share of the hands that take each action" className="hp-totals-list">
            {shown.map((o) => (
              <li key={o.action}>
                <i className="vr-fill hp-swatch" data-action={o.action} aria-hidden="true" />
                {o.name} <b className="font-num">{formatShare(totals[o.action])}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="hp-grid">
        {node.ref.kind === 'open' ? (
          <PreflopMatrix
            hands={node.ref.chart.hands}
            showExact={false}
            selectedHand={selectedHand}
            opensDialog={false}
            onSelectHand={(hand) => onSelectHand(hand)}
            selectsOnFocus
            chartStyle={chartStyle}
            evView={evShown ? { max: evMax } : undefined}
            closeThresholdBb={hasCloseHands(node.ref.chart.hands) ? closeThresholdOf(node.ref.chart) : undefined}
            isDimmed={isDimmed}
          />
        ) : (
          <VsRaiseGrid
            chart={node.ref.chart}
            selectedHand={selectedHand}
            onSelectHand={(hand) => onSelectHand(hand)}
            chartStyle={chartStyle}
            evView={evShown ? { max: evMax, decimals: 1 } : undefined}
            isDimmed={isDimmed}
          />
        )}
      </div>
    </section>
  );
}
