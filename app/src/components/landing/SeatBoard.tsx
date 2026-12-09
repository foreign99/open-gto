import { DEFAULT_OPEN_SIZE_BB, type Seat, type TableFormat } from '@schema/preflop.types';
import { Pause, Play } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { classifyOpen, findOpenChart, raiseFrequency } from '../../lib/charts';
import {
  formatPercent,
  getSeatInfo,
  openingPercentage,
  openingSeats,
  seatOpeningShares,
  seatPhrase,
  type AnyOpeningSeat,
} from '../../lib/preflop';
import { PlaceholderBanner } from '../../shell/PlaceholderBanner';
import { useReportShownFormat } from '../../shell/shown-format';
import { useOpeningDataset } from '../../shell/useOpeningDataset';
import { SuitText } from '../drill/PlayingCard';
import { SEAT_INFO } from '../drill/seat-info';
import { seatLabelWithShare } from '../SeatSelector';
import { PreflopMatrix } from '../PreflopMatrix';
import { SeatPicker } from '../table/SeatTable';
import { seatCount, TableSizeSwitch } from '../table/TableSizeSwitch';
import { describeHandReadout } from './handReadout';
import { useCountUp } from '../../shell/useCountUp';
import { useSeatTour } from './useSeatTour';
import '../../styles/landing.css';

const START_SEAT: AnyOpeningSeat = 'BTN';

/** The seat's name and the share of hands it raises, with the share counting up on a change. */
function SeatReadout({ seat, pct }: { seat: AnyOpeningSeat; pct: number | null }) {
  const shown = useCountUp(pct ?? 0);
  return (
    <div className="landing-readout">
      <p className="eyebrow landing-readout-seat">{SEAT_INFO[seat].name}</p>
      <p className="landing-readout-line">
        <span className="landing-readout-big font-num" aria-hidden="true">
          {Math.round(shown)}%
        </span>
        {pct !== null && <span className="sr-only">{formatPercent(pct)}</span>}
        <span className="landing-readout-words">
          <span>of hands raised from {seatPhrase(seat)}</span>
          <span>when everyone folds to you</span>
        </span>
      </p>
    </div>
  );
}

function TourToggle({ isOn, onToggle }: { isOn: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-label="Auto play"
      aria-pressed={isOn}
      title={isOn ? 'Pause the seat tour' : 'Play the seat tour'}
      className="focus-ring landing-tour-toggle"
      onClick={onToggle}
    >
      {isOn ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
    </button>
  );
}

/**
 * The live chart on the landing page, framed as a device: pick six or nine players and a
 * seat, and that seat's opening chart appears next to the table, with a one-line readout for
 * the chosen hand. Until the visitor picks something, the board steps through the seats on
 * its own.
 */
export function SeatBoard() {
  const [format, setFormat] = useState<TableFormat>('6max');
  const [seat, setSeat] = useState<AnyOpeningSeat>(START_SEAT);
  const [selected, setSelected] = useState('AKs');
  const board = useRef<HTMLElement>(null);
  const tour = useSeatTour(board, openingSeats(format), seat, setSeat);
  const dataset = useOpeningDataset(format);
  useReportShownFormat(format);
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
    <section ref={board} aria-labelledby="landing-board-title" className="landing-device-wrap">
      <h2 id="landing-board-title" className="sr-only">
        Pick a seat to see its chart
      </h2>
      <div className="landing-device panel">
        <div className="landing-device-top">
          <SeatReadout seat={seat} pct={chart ? openingPercentage(chart) : null} />
          <div className="landing-device-controls">
            <div className="landing-size">
              <TableSizeSwitch name="landing-table-size" format={format} onChange={changeFormat} />
            </div>
            <TourToggle isOn={tour.isOn} onToggle={() => tour.setOn(!tour.isOn)} />
          </div>
        </div>

        <div className="landing-device-body" {...tour.holdProps}>
          <div className="landing-seats">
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
                <span className="landing-felt-mark">
                  {seatCount(format)} players · 100bb
                </span>
              }
            />
          </div>
          <div className="landing-chart">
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
            <p aria-live={tour.isOn ? 'off' : 'polite'} className="landing-hand-readout font-num">
              {chart ? (
                <SuitText text={describeHandReadout(selected, pct, classifyOpen(pct))} />
              ) : (
                'Loading the chart'
              )}
            </p>
          </div>
        </div>
      </div>
      <PlaceholderBanner dataset={dataset} className="landing-device-note" />
    </section>
  );
}
