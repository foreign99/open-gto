import type { CSSProperties } from 'react';
import { seatPoint } from '../table/seat-geometry';
import { pointStyle, SeatFace } from '../table/SeatTable';
import type { TableView } from '../../lib/walk-view';
import '../../styles/walk.css';

/** How far from its seat toward the middle of the felt a seat's chips sit. */
const CHIP_REACH = 0.4;

function chipStyle(index: number, count: number): CSSProperties {
  const { x, y } = seatPoint(index, count);
  const at = (from: number) => from + (50 - from) * CHIP_REACH;
  return { '--seat-x': `${at(x).toFixed(2)}%`, '--seat-y': `${at(y).toFixed(2)}%` } as CSSProperties;
}

/** The table as a picture of the line: chips in front of each seat, what is behind, and the pot. */
export function WalkTable({ view }: { view: TableView }) {
  const count = view.seats.length;
  return (
    <div className="seat-table-wrap walk-table-wrap">
      <div className="seat-table walk-table" data-seats={count} role="img" aria-label={view.summary}>
        <div className="seat-table-felt" aria-hidden="true">
          <span className="walk-pot-label">Pot</span>
          <span className="walk-pot font-num">{view.pot}bb</span>
        </div>
        {view.seats.map((seat, index) => (
          <span
            key={seat.seat}
            className="seat-table-seat walk-seat"
            data-state={seat.folded ? 'folded' : undefined}
            data-acting={seat.acting ? '' : undefined}
            style={pointStyle(index, count)}
          >
            <SeatFace seat={seat.seat} detail={`${seat.stack}`} dealer={seat.dealer} />
          </span>
        ))}
        {view.seats.map((seat, index) =>
          seat.put > 0 ? (
            <span key={`${seat.seat}-bet`} className="walk-bet font-num" data-folded={seat.folded ? '' : undefined} data-kind={seat.chipKind ?? undefined} style={chipStyle(index, count)} aria-hidden="true">
              {seat.put}bb
            </span>
          ) : null,
        )}
      </div>
    </div>
  );
}
