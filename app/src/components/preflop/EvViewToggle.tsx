import { useId } from 'react';
import { SIMPLIFIED_LINE, type ChartStyle } from '../../lib/chart-style';
import { EV_LEGEND_TEXT, EV_UNAVAILABLE, evRampCss, type ChartView } from '../../lib/ev-view';
import '../../styles/table.css';

interface EvViewToggleProps {
  /** What the chart is showing: the strategy, or the EV of the best action. */
  view: ChartView;
  onChange: (view: ChartView) => void;
  /** False for a chart whose cells carry no EV: the EV choice stays on the switch, greyed. */
  available: boolean;
  /** Simplified or Mixed. Both props together put the second switch beside Strategy / EV. */
  chartStyle?: ChartStyle;
  onChartStyle?: (style: ChartStyle) => void;
}

const CHOICES: readonly { view: ChartView; label: string }[] = [
  { view: 'strategy', label: 'Strategy' },
  { view: 'ev', label: 'EV' },
];

const STYLE_CHOICES: readonly { style: ChartStyle; label: string }[] = [
  { style: 'simplified', label: 'Simplified' },
  { style: 'mixed', label: 'Mixed' },
];

/** The line under the controls that says what Simplified shows. Empty, but still taking its room, in Mixed and in the EV view, which has no mix. */
export function ChartStyleLine({ chartStyle, view }: { chartStyle: ChartStyle; view: ChartView }) {
  // The room stays when the line is empty, so the grid does not move between the views.
  if (chartStyle !== 'simplified' || view === 'ev') return <p className="pf-head-line" aria-hidden="true" />;
  return <p className="pf-head-line">{SIMPLIFIED_LINE}</p>;
}

/**
 * Strategy or EV above the grid, as two radio buttons in the same style as the other switches.
 * The slot is always drawn, so the heading does not change height from one chart to the next.
 */
export function EvViewToggle({ view, onChange, available, chartStyle, onChartStyle }: EvViewToggleProps) {
  const noteId = useId();
  const shown = available ? view : 'strategy';
  return (
    <div className="pf-view">
      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="sr-only">Show on the chart</legend>
        <div className="segments pf-view-segments">
          {CHOICES.map((choice) => {
            const disabled = choice.view === 'ev' && !available;
            return (
              <label key={choice.view} className="segment">
                <input
                  type="radio"
                  name="chart-view"
                  value={choice.view}
                  checked={shown === choice.view}
                  disabled={disabled}
                  aria-describedby={disabled ? noteId : undefined}
                  onChange={() => onChange(choice.view)}
                />
                <span>{choice.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {chartStyle && onChartStyle && (
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="sr-only">How each hand is drawn</legend>
          <div className="segments pf-view-segments">
            {STYLE_CHOICES.map((choice) => (
              <label key={choice.style} className="segment">
                <input
                  type="radio"
                  name="chart-style"
                  value={choice.style}
                  checked={chartStyle === choice.style}
                  // The EV view shows one number per hand, so there is no mix to switch.
                  disabled={shown === 'ev'}
                  onChange={() => onChartStyle(choice.style)}
                />
                <span>{choice.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {shown === 'ev' ? (
        <p className="pf-view-line pf-ev-legend">
          <i className="pf-ev-ramp" style={{ background: evRampCss() }} aria-hidden="true" />
          <span>{EV_LEGEND_TEXT}</span>
        </p>
      ) : (
        !available && (
          <p id={noteId} className="pf-view-line">
            {EV_UNAVAILABLE}
          </p>
        )
      )}
    </div>
  );
}
