import type { VsRaiseLegendKey } from '../../lib/vs-raise';
import '../../styles/vs-raise.css';

/** A small square in the look of one chart fill. */
export function FillSwatch({ kind }: { kind: VsRaiseLegendKey }) {
  return <i className="vr-swatch" data-kind={kind} aria-hidden="true" />;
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
