import { useId } from 'react';
import type { ChartStyle } from '../../lib/chart-style';
import { EV_UNAVAILABLE, type ChartView } from '../../lib/ev-view';
import '../../styles/frame.css';

interface ViewSwitchesProps {
  view: ChartView;
  onView: (view: ChartView) => void;
  /** False for a chart whose cells carry no EV: the EV choice stays on the switch, greyed. */
  hasEv: boolean;
  chartStyle: ChartStyle;
  onChartStyle: (style: ChartStyle) => void;
}

interface Choice<T extends string> {
  value: T;
  label: string;
}

const VIEWS: readonly Choice<ChartView>[] = [
  { value: 'strategy', label: 'Strategy' },
  { value: 'ev', label: 'EV' },
];

const STYLES: readonly Choice<ChartStyle>[] = [
  { value: 'simplified', label: 'Simplified' },
  { value: 'mixed', label: 'Mixed' },
];

interface SegProps<T extends string> {
  legend: string;
  name: string;
  value: T;
  choices: readonly Choice<T>[];
  onChange: (value: T) => void;
  isOff?: (value: T) => boolean;
  describedBy?: string;
}

function Seg<T extends string>({ legend, name, value, choices, onChange, isOff, describedBy }: SegProps<T>) {
  return (
    <fieldset className="of-seg">
      <legend className="sr-only">{legend}</legend>
      {choices.map((choice) => (
        <label key={choice.value}>
          <input
            type="radio"
            name={name}
            value={choice.value}
            checked={value === choice.value}
            disabled={isOff?.(choice.value)}
            aria-describedby={isOff?.(choice.value) ? describedBy : undefined}
            onChange={() => onChange(choice.value)}
          />
          <span>{choice.label}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** Strategy or EV, and Simplified or Mixed: the two switches of the chart header, as radio buttons. */
export function ViewSwitches({ view, onView, hasEv, chartStyle, onChartStyle }: ViewSwitchesProps) {
  const noteId = useId();
  const shown = hasEv ? view : 'strategy';
  return (
    <>
      <Seg legend="Show on the chart" name="chart-view" value={shown} choices={VIEWS} onChange={onView} isOff={(v) => v === 'ev' && !hasEv} describedBy={noteId} />
      {!hasEv && (
        <span id={noteId} className="sr-only">
          {EV_UNAVAILABLE}
        </span>
      )}
      <Seg legend="How each hand is drawn" name="chart-style" value={chartStyle} choices={STYLES} onChange={onChartStyle} isOff={() => shown === 'ev'} />
    </>
  );
}

/** A switch with any two or three choices, for the drill's chart switch. */
export { Seg as ChartSeg };
