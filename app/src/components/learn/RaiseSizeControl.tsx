import { OPEN_SIZES_BB, type Seat6Max } from '@schema/preflop.types';
import '../../styles/learn.css';

interface RaiseSizeControlProps {
  seat: Seat6Max;
  openSizeBb: number;
  onChange: (openSizeBb: number) => void;
}

/** What the player actually raises to. The small blind raises half a big blind more. */
export function raiseToBb(seat: Seat6Max, openSizeBb: number): number {
  return seat === 'SB' ? openSizeBb + 0.5 : openSizeBb;
}

/** Raise size in words, for example "2.5 big blinds". */
export function describeBigBlinds(bb: number): string {
  return `${bb} big blinds`;
}

/** Three raise sizes as radio buttons. The labels show what the chosen seat raises to. */
export function RaiseSizeControl({ seat, openSizeBb, onChange }: RaiseSizeControlProps) {
  return (
    <fieldset className="learn-sizes">
      <legend className="mb-2 text-sm font-semibold text-[var(--ink-primary)]">Raise size</legend>
      {OPEN_SIZES_BB.map((size) => (
        <label key={size} className="learn-size">
          <input
            type="radio"
            name="learn-size"
            value={size}
            checked={size === openSizeBb}
            onChange={() => onChange(size)}
          />
          <span>{describeBigBlinds(raiseToBb(seat, size))}</span>
        </label>
      ))}
    </fieldset>
  );
}
