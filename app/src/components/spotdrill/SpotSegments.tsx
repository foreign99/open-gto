import type { ReactNode } from 'react';

export interface SegmentChoice<T extends string> {
  value: T;
  label: ReactNode;
  disabled?: boolean;
}

interface SpotSegmentsProps<T extends string> {
  /** The group's name for a screen reader. */
  legend: string;
  /** The radio group name. Must be unique on the page. */
  name: string;
  choices: readonly SegmentChoice<T>[];
  value: T;
  onChange: (value: T) => void;
}

/** A row of radio buttons in the app's segmented-control look. Arrow keys move between them. */
export function SpotSegments<T extends string>({ legend, name, choices, value, onChange }: SpotSegmentsProps<T>) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="sr-only">{legend}</legend>
      <div className="segments">
        {choices.map((choice) => (
          <label key={choice.value} className="segment sd-segment">
            <input
              type="radio"
              name={name}
              value={choice.value}
              checked={value === choice.value}
              disabled={choice.disabled}
              onChange={() => onChange(choice.value)}
            />
            <span>{choice.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
