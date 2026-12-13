import type { CSSProperties } from 'react';
import type { ChartStyle } from '../../lib/chart-style';
import { chartTotals, type PlayNode } from '../../lib/hand-play';
import { formatShare } from '../../lib/vs-raise-labels';
import { PreflopMatrix } from '../PreflopMatrix';
import { VsRaiseGrid } from '../vsraise/VsRaiseGrid';
import '../../styles/hand-play.css';
import '../../styles/table.css';

interface HandChartProps {
  node: PlayNode;
  chartStyle: ChartStyle;
  onChartStyle: (style: ChartStyle) => void;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
  isDimmed?: (hand: string) => boolean;
}

const STYLE_CHOICES: readonly { style: ChartStyle; label: string }[] = [
  { style: 'simplified', label: 'Simplified' },
  { style: 'mixed', label: 'Mixed' },
];

/** The chart for the seat to act: title, Simplified or Mixed, the totals bar and the app's hand grid. */
export function HandChart({ node, chartStyle, onChartStyle, selectedHand, onSelectHand, isDimmed }: HandChartProps) {
  const totals = chartTotals(node.ref);
  const shown = node.options.filter((o) => o.pct > 0);
  const sum = shown.reduce((n, o) => n + o.pct, 0) || 1;
  return (
    <section aria-labelledby="hp-chart-heading" className="hp-panel hp-chart">
      <div className="hp-head">
        <h2 id="hp-chart-heading" className="hp-h">
          {node.title}
        </h2>
        <fieldset className="hp-style">
          <legend className="sr-only">How each hand is drawn</legend>
          <div className="segments pf-view-segments">
            {STYLE_CHOICES.map((choice) => (
              <label key={choice.style} className="segment">
                <input
                  type="radio"
                  name="hand-play-chart-style"
                  value={choice.style}
                  checked={chartStyle === choice.style}
                  onChange={() => onChartStyle(choice.style)}
                />
                <span>{choice.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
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
            isDimmed={isDimmed}
          />
        ) : (
          <VsRaiseGrid
            chart={node.ref.chart}
            selectedHand={selectedHand}
            onSelectHand={(hand) => onSelectHand(hand)}
            chartStyle={chartStyle}
            isDimmed={isDimmed}
          />
        )}
      </div>
    </section>
  );
}
