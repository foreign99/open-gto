import type { TableFormat } from '@schema/preflop.types';
import '../../styles/table.css';

const SIZES: readonly { format: TableFormat; label: string }[] = [
  { format: '6max', label: '6 players' },
  { format: '9max', label: '9 players' },
];

/** "six-player" or "nine-player", for sentences about the table. */
export function tableSizeWord(format: TableFormat): string {
  return format === '9max' ? 'nine-player' : 'six-player';
}

/** How many seats the table has. */
export function seatCount(format: TableFormat): number {
  return format === '9max' ? 9 : 6;
}

interface TableSizeSwitchProps {
  /** The radio group name. Must be unique on the page. */
  name: string;
  format: TableFormat;
  onChange: (format: TableFormat) => void;
  /** Sizes that stay on the switch but cannot be chosen, because this view has no charts for them. */
  unavailable?: readonly TableFormat[];
  /** The id of the text that says why those sizes are unavailable. Read with each of them. */
  noteId?: string;
}

/** Six or nine players, as two radio buttons. A size with no charts here stays visible and greyed; the screen says why. */
export function TableSizeSwitch({ name, format, onChange, unavailable = [], noteId }: TableSizeSwitchProps) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="eyebrow mb-2 p-0">Table size</legend>
      <div className="segments">
        {SIZES.map((size) => {
          const isUnavailable = unavailable.includes(size.format);
          return (
            <label key={size.format} className="segment">
              <input
                type="radio"
                name={name}
                value={size.format}
                checked={size.format === format}
                disabled={isUnavailable}
                aria-describedby={isUnavailable ? noteId : undefined}
                onChange={() => onChange(size.format)}
              />
              <span>{size.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
