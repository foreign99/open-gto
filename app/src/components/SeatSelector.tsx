import type { Seat, TableFormat } from '@schema/preflop.types';
import { BB_REASON, getSeatInfo, openingSeats, type AnyOpeningSeat } from '../lib/preflop';
import { SeatPicker } from './table/SeatTable';
import { seatCount } from './table/TableSizeSwitch';

interface SeatSelectorProps {
  format: TableFormat;
  seat: AnyOpeningSeat;
  onSelect: (seat: AnyOpeningSeat) => void;
  /** A short second line on each seat, such as the share of hands it raises. */
  detail?: (seat: AnyOpeningSeat) => string | undefined;
  /** True where the table sits under a heading of its own and needs no visible "Your seat". */
  isLegendHidden?: boolean;
}

/** The seat's name for a screen reader, with the share of hands it raises when that is shown. */
export function seatLabelWithShare(label: string, share: string | undefined): string {
  return share === undefined ? label : `${label}, raises ${share} of hands`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function openingSeatList(format: TableFormat): readonly Seat[] {
  return [...openingSeats(format), 'BB'];
}

/**
 * The seat picker for the opening seats, drawn as the table at every width. The big blind is
 * shown but cannot be chosen: its seat says "no chart".
 */
export function SeatSelectorTable({ format, seat, onSelect, detail, isLegendHidden = false }: SeatSelectorProps) {
  const shareOf = (option: Seat) => (option === 'BB' ? undefined : detail?.(option));
  return (
    <SeatPicker
      legend="Your seat"
      isLegendHidden={isLegendHidden}
      name="learn-seat"
      seats={openingSeatList(format)}
      value={seat}
      onSelect={(option) => {
        if (option !== 'BB') onSelect(option);
      }}
      seatLabel={(option) => seatLabelWithShare(getSeatInfo(option, format).label, shareOf(option))}
      isDisabled={(option) => option === 'BB'}
      detail={(option) => (option === 'BB' ? 'no chart' : shareOf(option))}
      centre={
        <span className="learn-felt-mark">
          <span>{seatCount(format)} players</span>
          <span>100 big blinds each</span>
        </span>
      }
    />
  );
}

/** What the chosen seat is, and why the big blind has no opening chart. */
export function SeatSelectorNotes({ format, seat }: Pick<SeatSelectorProps, 'format' | 'seat'>) {
  const info = getSeatInfo(seat, format);
  return (
    <>
      <p className="learn-seat-note" aria-live="polite">
        <strong>{capitalise(info.name)}.</strong> {info.gloss}
      </p>
      <p className="learn-seat-aside">{BB_REASON}</p>
    </>
  );
}

/** The table and the notes together, where a screen has no separate place for each. */
export function SeatSelector(props: SeatSelectorProps) {
  return (
    <section aria-label="Seat" className="min-w-0">
      <SeatSelectorTable {...props} />
      <SeatSelectorNotes format={props.format} seat={props.seat} />
    </section>
  );
}
