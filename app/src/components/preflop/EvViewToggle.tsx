import { useId } from 'react';
import { EV_LEGEND_TEXT, EV_UNAVAILABLE, evRampCss, type ChartView } from '../../lib/ev-view';
import '../../styles/table.css';

interface EvViewToggleProps {
  /** What the chart is showing: the strategy, or the EV of the best action. */
  view: ChartView;
  onChange: (view: ChartView) => void;
  /** False for a chart whose cells carry no EV: the EV choice stays on the switch, greyed. */
  available: boolean;
}

const CHOICES: readonly { view: ChartView; label: string }[] = [
  { view: 'strategy', label: 'Strategy' },
  { view: 'ev', label: 'EV' },
];

/**
 * Strategy or EV above the grid, as two radio buttons in the same style as the other switches.
 * The slot is always drawn, so the heading does not change height from one chart to the next.
 */
export function EvViewToggle({ view, onChange, available }: EvViewToggleProps) {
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
