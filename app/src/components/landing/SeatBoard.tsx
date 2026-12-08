import { DEFAULT_OPEN_SIZE_BB, type Seat, type TableFormat } from '@schema/preflop.types';
import { Pause, Play } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { classifyOpen, findOpenChart, raiseFrequency } from '../../lib/charts';
import {
  getSeatInfo,
  openingSeats,
  seatOpeningShares,
  seatPhrase,
  type AnyOpeningSeat,
} from '../../lib/preflop';
import { PlaceholderBanner } from '../../shell/PlaceholderBanner';
import { useOpeningDataset } from '../../shell/useOpeningDataset';
import { SuitText } from '../drill/PlayingCard';
import { seatLabelWithShare } from '../SeatSelector';
import { ChartLegend } from '../learn/ChartLegend';
import { PreflopMatrix } from '../PreflopMatrix';
import { describeBigBlinds, raiseToBb } from '../learn/RaiseSizeControl';
import { SeatPicker } from '../table/SeatTable';
import { TableSizeSwitch } from '../table/TableSizeSwitch';
import { describeHandReadout } from './handReadout';
import { useSeatTour } from './useSeatTour';

const START_SEAT: AnyOpeningSeat = 'BTN';

/**
 * The live table on the landing page: pick six or nine players and a seat, and that seat's
 * opening chart appears next to it, with a one-line readout for the chosen hand. Until the
 * visitor picks something, the board steps through the seats on its own.
 */
export function SeatBoard() {
  const [format, setFormat] = useState<TableFormat>('6max');
  const [seat, setSeat] = useState<AnyOpeningSeat>(START_SEAT);
  const [selected, setSelected] = useState('AKs');
  const board = useRef<HTMLElement>(null);
  const tour = useSeatTour(board, openingSeats(format), seat, setSeat);
  const dataset = useOpeningDataset(format);
  const shares = useMemo(
    () => (dataset ? seatOpeningShares(dataset, DEFAULT_OPEN_SIZE_BB) : new Map<Seat, string>()),
    [dataset],
  );
  const seats: readonly Seat[] = [...openingSeats(format), 'BB'];
  const chart = dataset ? findOpenChart(dataset, seat, DEFAULT_OPEN_SIZE_BB) : undefined;
  const freq = chart?.hands[selected];
  const pct = freq ? raiseFrequency(freq) : 0;

  const changeFormat = (next: TableFormat) => {
    tour.setOn(false);
    setFormat(next);
    if (!openingSeats(next).includes(seat)) setSeat(START_SEAT);
  };

  return (
    <section ref={board} aria-labelledby="landing-board-title" className="landing-board">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id="landing-board-title" className="text-lg font-semibold">
            Pick a seat to see its chart
          </h2>
          <p className="mt-0.5 text-base text-[var(--ink-muted)]">
            Everyone before you has folded and you raise to{' '}
            {describeBigBlinds(raiseToBb(seat, DEFAULT_OPEN_SIZE_BB))}.
          </p>
        </div>
        <button
          type="button"
          aria-pressed={tour.isOn}
          className="segment landing-tour-toggle shrink-0"
          onClick={() => tour.setOn(!tour.isOn)}
        >
          {tour.isOn ? <Pause aria-hidden="true" size={16} /> : <Play aria-hidden="true" size={16} />}
          Auto play
        </button>
      </div>
      <div className="mt-3">
        <TableSizeSwitch name="landing-table-size" format={format} onChange={changeFormat} />
      </div>

      <div className="landing-board-body mt-4" {...tour.holdProps}>
        <SeatPicker
          legend="Seat"
          name="landing-seat"
          seats={seats}
          value={seat}
          onSelect={(option) => {
            if (option === 'BB') return;
            tour.setOn(false);
            setSeat(option);
          }}
          seatLabel={(option) => seatLabelWithShare(getSeatInfo(option, format).label, shares.get(option))}
          isDisabled={(option) => option === 'BB'}
          detail={(option) => (option === 'BB' ? 'no chart' : shares.get(option))}
          centre={
            <>
              <span className="seat-table-figure font-mono-num">{shares.get(seat) ?? ''}</span>
              <span>of hands raised from {seatPhrase(seat)}</span>
            </>
          }
        />
        <div className="min-w-0">
          <div className="landing-tray">
            {chart ? (
              <PreflopMatrix
                hands={chart.hands}
                showExact={false}
                selectedHand={selected}
                opensDialog={false}
                onSelectHand={(hand) => {
                  tour.setOn(false);
                  setSelected(hand);
                }}
                label={`Opening chart for ${seatPhrase(seat)}`}
                selectsOnFocus
              />
            ) : (
              <div className="landing-grid-skeleton animate-pulse motion-reduce:animate-none" />
            )}
          </div>
          <p
            aria-live={tour.isOn ? 'off' : 'polite'}
            className="font-mono-num mt-3 min-h-6 text-base font-semibold text-[var(--ink-primary)]"
          >
            {chart ? (
              <SuitText text={describeHandReadout(selected, pct, classifyOpen(pct))} />
            ) : (
              'Loading the chart'
            )}
          </p>
          <div className="mt-3">
            <ChartLegend showExact={false} />
          </div>
        </div>
      </div>
      <PlaceholderBanner dataset={dataset} className="mt-4" />
    </section>
  );
}
