import type { CSSProperties } from 'react';
import { seatPoint } from '../table/seat-geometry';
import '../../styles/table.css';

interface MiniTableProps {
  /** Every seat in order of action, blinds last. */
  seats: readonly string[];
  /** The seat drawn lit, in champagne. */
  lit: string;
  /** What is printed on the felt. */
  centre: string;
}

const pointStyle = (index: number, count: number) => {
  const { x, y } = seatPoint(index, count);
  return { '--seat-x': `${x.toFixed(2)}%`, '--seat-y': `${y.toFixed(2)}%` } as CSSProperties;
};

/**
 * A small picture of the table for the landing page's tiles, in the table's own look. It is
 * decoration only: no inputs, and the caller hides it from assistive technology.
 */
export function MiniTable({ seats, lit, centre }: MiniTableProps) {
  return (
    <div className="seat-table-wrap">
      <div className="seat-table" data-seats={seats.length}>
        <div className="seat-table-felt">
          <span className="landing-felt-mark">{centre}</span>
        </div>
        {seats.map((seat, index) => (
          <span
            key={seat}
            className="seat-table-seat"
            data-state={seat === lit ? 'hero' : undefined}
            style={pointStyle(index, seats.length)}
          >
            <span className="seat-table-name">{seat}</span>
            {seat === 'BTN' && <span className="seat-table-dealer">D</span>}
          </span>
        ))}
      </div>
    </div>
  );
}
