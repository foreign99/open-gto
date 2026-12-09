import type { Seat } from '@schema/preflop.types';
import '../../styles/table.css';

interface RaiseSizeControlProps {
  seat: Seat;
  /** The table raise sizes that have a chart for this seat, smallest first. */
  sizes: readonly number[];
  openSizeBb: number;
  onChange: (openSizeBb: number) => void;
}

/** What the player actually raises to. The small blind raises half a big blind more. */
export function raiseToBb(seat: Seat, openSizeBb: number): number {
  return seat === 'SB' ? openSizeBb + 0.5 : openSizeBb;
}

/** Raise size in words, for example "2.5 big blinds". */
export function describeBigBlinds(bb: number): string {
  return `${bb} big blinds`;
}

/** Raise size in short form for a tight control, for example "2.5bb". */
function shortBigBlinds(bb: number): string {
  return `${bb}bb`;
}

/**
 * The raise sizes as radio buttons. The labels show what the chosen seat raises to: short
 * on screen ("2.5bb"), spelled out for a screen reader ("2.5 big blinds").
 */
export function RaiseSizeControl({ seat, sizes, openSizeBb, onChange }: RaiseSizeControlProps) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="eyebrow mb-2 p-0">Raise size</legend>
      <div className="segments">
        {sizes.map((size) => (
          <label key={size} className="segment">
            <input
              type="radio"
              name="learn-size"
              value={size}
              checked={size === openSizeBb}
              onChange={() => onChange(size)}
              aria-label={describeBigBlinds(raiseToBb(seat, size))}
            />
            <span className="font-num">{shortBigBlinds(raiseToBb(seat, size))}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
