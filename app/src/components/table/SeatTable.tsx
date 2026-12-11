import type { CSSProperties, ReactNode } from 'react';
import { seatPoint, seatStateFor } from './seat-geometry';
import '../../styles/table.css';

const DEALER_SEAT = 'BTN';

/** Where a seat sits, as the two custom properties the stylesheet reads. */
export function pointStyle(index: number, seatCount: number, bottomIndex?: number): CSSProperties {
  const { x, y } = seatPoint(index, seatCount, bottomIndex);
  return { '--seat-x': `${x.toFixed(2)}%`, '--seat-y': `${y.toFixed(2)}%` } as CSSProperties;
}

interface SeatFaceProps {
  seat: string;
  detail?: string;
  /** What is printed as the name, when it is not the seat's own name (a lesson shows "?"). */
  text?: string;
  /** False leaves the dealer disc off the button seat. */
  dealer?: boolean;
}

/** The name, the line under it and the dealer disc, drawn inside a seat. All of it is hidden from screen readers: the seat carries its own name. */
export function SeatFace({ seat, detail, text = seat, dealer = true }: SeatFaceProps) {
  return (
    <>
      <span className="seat-table-name" aria-hidden="true">
        {text}
      </span>
      {detail !== undefined && (
        <span className="seat-table-detail font-num" aria-hidden="true">
          {detail}
        </span>
      )}
      {dealer && seat === DEALER_SEAT && (
        <span className="seat-table-dealer" aria-hidden="true">
          D
        </span>
      )}
    </>
  );
}

interface SeatPickerProps<S extends string> {
  legend: string;
  /** Keeps the legend for screen readers only, where the table is not given a visible label. */
  isLegendHidden?: boolean;
  /** The radio group name. Must be unique on the page. */
  name: string;
  /** Every seat at the table in order of action, blinds last. */
  seats: readonly S[];
  value: S | null;
  onSelect: (seat: S) => void;
  /** The name a screen reader announces, such as "CO (cutoff)". */
  seatLabel: (seat: S) => string;
  isDisabled?: (seat: S) => boolean;
  /** A short second line on the seat, such as "27%". */
  detail?: (seat: S) => string | undefined;
  /** What is printed on the felt. */
  centre?: ReactNode;
  /** Radios that belong to the same group but sit off the table, such as "All seats". */
  beforeTable?: ReactNode;
}

/**
 * The table as a seat picker, for six or nine seats, at every screen width. Real radio
 * inputs, so arrow keys move between seats and a screen reader hears one group.
 */
export function SeatPicker<S extends string>({
  legend,
  isLegendHidden = false,
  name,
  seats,
  value,
  onSelect,
  seatLabel,
  isDisabled,
  detail,
  centre,
  beforeTable,
}: SeatPickerProps<S>) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className={isLegendHidden ? 'sr-only' : 'eyebrow mb-2 p-0'}>{legend}</legend>
      {beforeTable}
      <div className="seat-table-wrap">
        <div className="seat-table" data-seats={seats.length}>
          <div className="seat-table-felt" aria-hidden={centre === undefined}>
            {centre}
          </div>
          {seats.map((seat, index) => (
            <label key={seat} className="seat-table-seat" style={pointStyle(index, seats.length)}>
              <input
                type="radio"
                name={name}
                value={seat}
                checked={seat === value}
                disabled={isDisabled?.(seat) ?? false}
                aria-label={seatLabel(seat)}
                onChange={() => onSelect(seat)}
              />
              <SeatFace seat={seat} detail={detail?.(seat)} />
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  );
}

interface TableSceneProps {
  /** Every seat at the table in order of action, blinds last. */
  seats: readonly string[];
  hero: string;
  /** The whole picture in words: it is exposed as one image. */
  label: string;
  /** What is printed on the felt, such as the size of the pot. */
  centre: ReactNode;
  /** Chips a seat has already put in, such as the blinds, keyed by seat. */
  bets?: Readonly<Record<string, string>>;
  /** The player's two cards, laid on the felt in front of their seat. */
  children: ReactNode;
}

/**
 * The table as the player sees an opening spot: their own seat at the bottom with their cards
 * in front of it, the seats that have folded, and the seats still to act.
 */
export function TableScene({ seats, hero, label, centre, bets = {}, children }: TableSceneProps) {
  const heroIndex = seats.indexOf(hero);
  return (
    <div className="seat-table-wrap table-scene">
      <div className="seat-table" data-seats={seats.length} role="img" aria-label={label}>
        <div className="seat-table-felt" aria-hidden="true">
          {centre}
        </div>
        {seats.map((seat, index) => {
          const state = seatStateFor(index, heroIndex);
          return (
            <span
              key={seat}
              className="seat-table-seat"
              data-state={state}
              style={pointStyle(index, seats.length, heroIndex)}
            >
              <SeatFace seat={seat} detail={bets[seat] ?? (state === 'hero' ? 'You' : undefined)} />
            </span>
          );
        })}
      </div>
      <div className="table-scene-hand">{children}</div>
    </div>
  );
}
