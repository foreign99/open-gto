import {
  DEFAULT_OPEN_SIZE_BB,
  type PreflopChart,
  type Seat,
  type TableFormat,
} from '@schema/preflop.types';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChartNotes } from '../components/learn/ChartNotes';
import { CHART_STATE_HELP, CLOSE_MARK_HELP, ChartLegend, CloseLegend } from '../components/learn/ChartLegend';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { ChartHeader, PreflopShell } from '../components/preflop/PreflopShell';
import { useCountUp } from '../shell/useCountUp';
import { HandDetailPanel, HandDetailSheet, type HandSpot } from '../components/HandDetailSheet';
import { BasicsEntry } from '../components/basics/BasicsEntry';
import { SpotsEntry } from '../components/spots/SpotsEntry';
import { PreflopMatrix } from '../components/PreflopMatrix';
import { SeatSelector } from '../components/SeatSelector';
import { TableSizeSwitch, tableSizeWord } from '../components/table/TableSizeSwitch';
import { findOpenChart, listOpenSizes } from '../lib/charts';
import { returnTo } from '../lib/basics-entry';
import { closeThresholdOf, hasCloseHands } from '../lib/close-mark';
import { explainSeat } from '../lib/explain';
import {
  DEFAULT_LEARN_PREFS,
  learnFormat,
  loadLearnPrefs,
  saveLearnPrefs,
  type LearnPrefs,
} from '../lib/learn-prefs';
import {
  formatPercent,
  getSeatInfo,
  openingPercentage,
  openingSeats,
  seatOpeningShares,
  seatPhrase,
  type AnyOpeningSeat,
} from '../lib/preflop';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { routeHref } from '../shell/routes';
import { useReportShownFormat } from '../shell/shown-format';
import { useMediaQuery } from '../shell/useMediaQuery';
import { useOpeningDataset } from '../shell/useOpeningDataset';
import '../styles/learn.css';

/** The hand chosen in the chart, and whether its detail was opened as a dialog or in the panel. */
interface HandSelection {
  hand: string;
  shownIn: 'dialog' | 'panel';
}

/** From this width the hand detail sits beside the chart instead of opening as a dialog. */
const PANEL_QUERY = '(min-width: 1281px)';

function sizeSummary(seat: AnyOpeningSeat, openSizeBb: number, raiseLabel: string | undefined): string {
  if (seat === 'SB') return raiseLabel ?? 'Raise to a little more than the other seats';
  return `Raise size: ${openSizeBb} big blinds`;
}

/** The prefs after a change of table size. A seat the new table lacks falls back to the default. */
function withFormat(prefs: LearnPrefs, format: TableFormat): LearnPrefs {
  const seat = openingSeats(format).includes(prefs.seat) ? prefs.seat : DEFAULT_LEARN_PREFS.seat;
  const { openSizeBb } = prefs;
  return format === '9max' ? { seat, openSizeBb, format } : { seat, openSizeBb };
}

/** The wanted raise size if this seat has a chart for it, otherwise the nearest thing on offer. */
function sizeToShow(sizes: readonly number[], wanted: number): number {
  if (sizes.length === 0 || sizes.includes(wanted)) return wanted;
  return sizes.includes(DEFAULT_OPEN_SIZE_BB) ? DEFAULT_OPEN_SIZE_BB : sizes[0];
}

/** The opening charts: pick a table, a seat and a raise size, read the grid, tap a hand for detail. */
export function LearnScreen() {
  const [prefs, setPrefs] = useState<LearnPrefs>(loadLearnPrefs);
  const format = learnFormat(prefs);
  const dataset = useOpeningDataset(format);
  const [showExact, setShowExact] = useState(false);
  const [selection, setSelection] = useState<HandSelection | null>(null);
  const returnFocusTo = useRef<HTMLButtonElement | null>(null);
  const hasPanel = useMediaQuery(PANEL_QUERY);
  useReportShownFormat(format);

  useEffect(() => saveLearnPrefs(prefs), [prefs]);

  const closeSheet = useCallback(() => {
    setSelection(null);
    returnFocusTo.current?.focus();
  }, []);

  const { seat } = prefs;
  const sizes = useMemo(() => (dataset ? listOpenSizes(dataset, seat) : []), [dataset, seat]);
  const openSizeBb = sizeToShow(sizes, prefs.openSizeBb);
  const shares = useMemo(
    () => (dataset ? seatOpeningShares(dataset, openSizeBb) : new Map<Seat, string>()),
    [dataset, openSizeBb],
  );
  const chart = dataset ? findOpenChart(dataset, seat, openSizeBb) : undefined;
  const spot: HandSpot = {
    format,
    seat,
    openSizeBb,
    raiseLabel: chart?.raiseLabel ?? '',
    closeThresholdBb: closeThresholdOf(chart),
  };
  // A hand picked in the panel must not pop the dialog open when the window gets narrower.
  const isShown = selection !== null && (hasPanel || selection.shownIn === 'dialog');
  const selectedHand = isShown ? selection.hand : null;
  const frequencies = selectedHand && chart ? (chart.hands[selectedHand] ?? null) : null;

  return (
    <PreflopShell
      title="Opening charts"
      current="opening"
      settings={
        <div className="pf-settings-row">
          <TableSizeSwitch
            name="learn-table-size"
            format={format}
            onChange={(next) => setPrefs(withFormat(prefs, next))}
          />
          {sizes.length > 0 && (
            <RaiseSizeControl
              seat={seat}
              sizes={sizes}
              openSizeBb={openSizeBb}
              onChange={(next) => setPrefs({ ...prefs, openSizeBb: next })}
            />
          )}
        </div>
      }
      controls={
        <div className="learn-section">
          <SeatSelector
            format={format}
            seat={seat}
            onSelect={(next) => setPrefs({ ...prefs, seat: next })}
            detail={(option) => shares.get(option)}
          />
        </div>
      }
      about={
        <>
          <p className="learn-lede">
            Which hands to raise when everyone before you has folded, in a {tableSizeWord(format)}{' '}
            cash game with 100 big blinds each.
          </p>
          <BasicsEntry
            screen="learn"
            variant="button"
            fill
            helper="Seats, and how to read this chart."
            onOpen={returnTo('/learn', 'the charts')}
          />
          <SpotsEntry variant="button" fill helper="Eight situations after the flop, with the answer." />
        </>
      }
      {...chartParts({
        isLoading: dataset === null,
        chart,
        seat,
        openSizeBb,
        showExact,
        onShowExact: setShowExact,
        selectedHand,
        opensDialog: !hasPanel,
        onSelectHand: (hand, cell) => {
          returnFocusTo.current = cell;
          setSelection({ hand, shownIn: hasPanel ? 'panel' : 'dialog' });
        },
        notice: <PlaceholderBanner dataset={dataset} className="learn-notice" />,
      })}
      detail={hasPanel ? <HandDetailPanel hand={selectedHand} frequencies={frequencies} spot={spot} /> : null}
      notes={
        <>
          {chart && <ChartNotes chart={chart} />}
          <SeatNotes seat={seat} format={format} hasCloseMark={chart ? hasCloseHands(chart.hands) : false} />
        </>
      }
      after={
        <HandDetailSheet
          hand={hasPanel ? null : selectedHand}
          frequencies={hasPanel ? null : frequencies}
          spot={spot}
          onClose={closeSheet}
        />
      }
    />
  );
}

interface ChartSectionProps {
  isLoading: boolean;
  chart: PreflopChart | undefined;
  seat: AnyOpeningSeat;
  openSizeBb: number;
  showExact: boolean;
  onShowExact: (showExact: boolean) => void;
  selectedHand: string | null;
  opensDialog: boolean;
  onSelectHand: (hand: string, cell: HTMLButtonElement) => void;
  /** The placeholder line, shown under the grid beside the switch. */
  notice: ReactNode;
}

/** A share as the headline figure: whole numbers, "<1%" for a tiny share. */
function headlinePercent(pct: number): string {
  return pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
}

/**
 * The seat's raise share as a big number that counts to its new value. A screen reader
 * hears the whole sentence once instead of the moving number.
 */
function RaiseShare({ seat, chart }: { seat: AnyOpeningSeat; chart: PreflopChart }) {
  const pct = openingPercentage(chart);
  const shown = useCountUp(pct);
  const settled = Math.abs(shown - pct) < 0.05;
  return (
    <h2 className="learn-share" aria-live="polite">
      <span className="sr-only">
        From {seatPhrase(seat)} you raise about {formatPercent(pct)} of hands.
      </span>
      <span className="learn-share-figure font-num" aria-hidden="true">
        {settled ? headlinePercent(pct) : `${Math.round(shown)}%`}
      </span>
      <span className="learn-share-words" aria-hidden="true">
        <span>of hands raised</span>
        <b>from {seatPhrase(seat)}</b>
      </span>
    </h2>
  );
}

/** The three parts of the centre column: the heading block, the grid, and what sits under the grid. */
function chartParts({
  isLoading,
  chart,
  seat,
  openSizeBb,
  showExact,
  onShowExact,
  selectedHand,
  opensDialog,
  onSelectHand,
  notice,
}: ChartSectionProps): { header: ReactNode; grid: ReactNode; foot: ReactNode } {
  if (isLoading) {
    return {
      header: null,
      grid: (
        <p role="status" className="learn-hint">
          Loading charts
        </p>
      ),
      foot: null,
    };
  }
  if (!chart) {
    return {
      header: null,
      grid: (
        <div className="learn-unavailable panel">
          <p className="learn-unavailable-title">Not available yet</p>
          <p className="learn-hint">
            The chart for {seatPhrase(seat)} at {openSizeBb} big blinds is not ready. Try another seat
            or raise size.
          </p>
        </div>
      ),
      foot: null,
    };
  }
  const hasClose = hasCloseHands(chart.hands);
  return {
    header: (
      <ChartHeader
        heading={<RaiseShare seat={seat} chart={chart} />}
        summary={<p className="pf-summary">{sizeSummary(seat, openSizeBb, chart.raiseLabel)}</p>}
        legend={<ChartLegend showExact={showExact} />}
      />
    ),
    grid: (
      <PreflopMatrix
        hands={chart.hands}
        showExact={showExact}
        selectedHand={selectedHand}
        opensDialog={opensDialog}
        onSelectHand={onSelectHand}
        closeThresholdBb={hasClose ? closeThresholdOf(chart) : undefined}
      />
    ),
    foot: (
      <div className="learn-chart-foot">
        <label className="learn-switch">
          <input
            type="checkbox"
            role="switch"
            checked={showExact}
            onChange={(event) => onShowExact(event.target.checked)}
            className="focus-ring"
          />
          Show exact percentages
        </label>
        {hasClose && <CloseLegend thresholdBb={closeThresholdOf(chart)} />}
        {notice}
      </div>
    ),
  };
}

interface SeatNotesProps {
  seat: AnyOpeningSeat;
  format: TableFormat;
  /** True when the chart on screen has close-decision marks to explain. */
  hasCloseMark: boolean;
}

function SeatNotes({ seat, format, hasCloseMark }: SeatNotesProps) {
  return (
    <div className="learn-notes">
      <section aria-label={`About ${getSeatInfo(seat, format).name}`}>
        <h2 className="learn-notes-title">Why this seat plays as it does</h2>
        <p className="learn-notes-text">{explainSeat(seat, format)}</p>
        <a href={routeHref('/about')} className="focus-ring learn-notes-link">
          How was this computed?
        </a>
      </section>
      <section aria-label="Reading the chart">
        <h2 className="learn-notes-title">Reading the chart</h2>
        <p className="learn-notes-text">
          Pairs run down the diagonal, suited hands sit above it and offsuit hands below. Find a
          hand by its two ranks: the row gives one card and the column the other. {CHART_STATE_HELP}
          {hasCloseMark && ` ${CLOSE_MARK_HELP}`}
        </p>
      </section>
    </div>
  );
}
