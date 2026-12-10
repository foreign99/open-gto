import type { VsRaiseChart } from '@schema/vs-raise.types';
import type { CSSProperties } from 'react';
import { getVsRaiseCell, vsRaiseLegend, type VsRaiseLegendKey } from '../../lib/vs-raise';
import { handName } from '../../lib/preflop';
import { NOT_IN_RANGE_DETAIL, NOT_IN_RANGE_LABEL, vsRaiseCloseText } from '../../lib/vs-raise-labels';
import { cellFills, describeGap, detailRows, totalRows } from '../../lib/vs-raise-view';
import { CloseSwatch } from '../learn/ChartLegend';
import '../../styles/vs-raise.css';

/** A small square in the look of one chart fill. */
export function FillSwatch({ kind }: { kind: VsRaiseLegendKey }) {
  return <i className="vr-swatch" data-kind={kind} aria-hidden="true" />;
}

/** The chart's legend: one line for each action in use, the grey cell and the close dot, from `vsRaiseLegend`. */
export function VsRaiseLegend({ chart }: { chart: VsRaiseChart }) {
  return (
    <ul aria-label="Legend" className="learn-legend vr-legend">
      {vsRaiseLegend(chart).map((entry) => (
        <li key={entry.key}>
          {entry.key === 'close' ? <CloseSwatch /> : <FillSwatch kind={entry.key} />}
          <span>
            {entry.label}
            {entry.key === 'not-in-range' && entry.detail ? <span className="vr-legend-detail"> {entry.detail}</span> : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The share of the hero's range that takes each action, as a bar and a row of figures. */
export function VsRaiseTotals({ chart }: { chart: VsRaiseChart }) {
  const rows = totalRows(chart);
  const sum = rows.reduce((total, row) => total + row.pct, 0) || 1;
  return (
    <section aria-label="Totals for this chart" className="vr-totals">
      <p className="eyebrow">Across all the hands you hold here</p>
      <div className="vr-totals-bar" aria-hidden="true">
        {rows.map((row) => (
          <i key={row.action} className="vr-fill" data-action={row.action} style={{ flexBasis: `${(row.pct / sum) * 100}%` } as CSSProperties} />
        ))}
      </div>
      <ul className="vr-totals-list">
        {rows.map((row) => (
          <li key={row.action}>
            <FillSwatch kind={row.action} />
            <span>{row.label}</span>
            <b className="font-num">{row.text}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** What the chosen hand does here: every action's exact share and the value gap. */
export function VsRaiseHandDetail({ chart, hand }: { chart: VsRaiseChart; hand: string | null }) {
  const cell = hand ? getVsRaiseCell(chart, hand) : undefined;
  if (!hand || !cell) {
    return (
      <section aria-label="Selected hand" className="vr-detail panel">
        <p className="vr-detail-empty">Tap or focus a hand to see how often each action is used.</p>
      </section>
    );
  }
  const rows = detailRows(chart, cell);
  const gap = describeGap(cell);
  const fills = cellFills(chart, cell);
  return (
    <section aria-label="Selected hand" className="vr-detail panel">
      <h2 className="vr-detail-title">
        {handName(hand)} <span className="font-num vr-detail-code">{hand}</span>
      </h2>
      {!cell.inRange ? (
        <>
          <p className="vr-detail-line">{NOT_IN_RANGE_LABEL}</p>
          <p className="vr-detail-note">{NOT_IN_RANGE_DETAIL}</p>
        </>
      ) : (
        <>
          <div className="vr-detail-bar" aria-hidden="true">
            {fills.map((fill) => (
              <i key={fill.action} className="vr-fill" data-action={fill.action} style={{ flexBasis: `${fill.widthPct}%` } as CSSProperties} />
            ))}
          </div>
          <dl className="vr-detail-rows">
            {rows.map((row) => (
              <div key={row.action} data-zero={row.pct === 0 || undefined}>
                <dt>
                  <FillSwatch kind={row.action} />
                  {row.label}
                </dt>
                <dd className="font-num">{row.text}</dd>
              </div>
            ))}
          </dl>
          {cell.isClose && <p className="vr-detail-line">{vsRaiseCloseText()}</p>}
          {gap && <p className="vr-detail-note">{gap}</p>}
        </>
      )}
    </section>
  );
}

/** The notes that come with a chart, in the status file's order, printed in full under the chart. */
export function VsRaiseNotes({ notes }: { notes: readonly string[] }) {
  if (notes.length === 0) return null;
  return (
    <section aria-label="Notes on this chart" className="vr-notes">
      <h2 className="learn-notes-title">Notes on this chart</h2>
      <ul>
        {notes.map((note) => (
          <li key={note}>{note}</li>
        ))}
      </ul>
    </section>
  );
}

interface RadioGroupProps<T extends string> {
  legend: string;
  name: string;
  options: readonly T[];
  value: T | undefined;
  label: (option: T) => string;
  accessibleName?: (option: T) => string;
  onSelect: (option: T) => void;
}

/** A row of radio chips in a ruled box. Native radios, so the arrow keys and screen readers work. */
export function RadioGroup<T extends string>({ legend, name, options, value, label, accessibleName, onSelect }: RadioGroupProps<T>) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="eyebrow mb-2 p-0">{legend}</legend>
      <div className="segments">
        {options.map((option) => (
          <label key={option} className="segment">
            <input
              type="radio"
              name={name}
              value={option}
              checked={value === option}
              aria-label={accessibleName?.(option)}
              onChange={() => onSelect(option)}
            />
            <span>{label(option)}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
