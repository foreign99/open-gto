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
}

/** The seat's name for a screen reader, with the share of hands it raises when that is shown. */
export function seatLabelWithShare(label: string, share: string | undefined): string {
  return share === undefined ? label : `${label}, raises ${share} of hands`;
}

/**
 * Seat picker for the opening seats, drawn as the table at every width. The big blind is
 * shown but cannot be chosen, and the reason is printed below.
 */
export function SeatSelector({ format, seat, onSelect, detail }: SeatSelectorProps) {
  const seats: readonly Seat[] = [...openingSeats(format), 'BB'];
  const info = getSeatInfo(seat, format);
  const shareOf = (option: Seat) => (option === 'BB' ? undefined : detail?.(option));
  return (
    <section aria-label="Seat" className="min-w-0">
      <SeatPicker
        legend="Your seat"
        name="learn-seat"
        seats={seats}
        value={seat}
        onSelect={(option) => {
          if (option !== 'BB') onSelect(option);
        }}
        seatLabel={(option) => seatLabelWithShare(getSeatInfo(option, format).label, shareOf(option))}
        isDisabled={(option) => option === 'BB'}
        detail={shareOf}
        centre={
          <>
            <span>{seatCount(format)} players</span>
            <span className="font-normal">100 big blinds each</span>
          </>
        }
      />
      <p className="mt-3 text-sm text-[var(--ink-primary)]" aria-live="polite">
        <strong className="font-semibold">{info.label}:</strong> {info.gloss}
      </p>
      <p className="mt-1.5 text-sm text-[var(--ink-muted)]">{BB_REASON}</p>
    </section>
  );
}
