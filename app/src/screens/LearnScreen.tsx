import {
  DEFAULT_OPEN_SIZE_BB,
  type PreflopChart,
  type Seat,
  type TableFormat,
} from '@schema/preflop.types';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChartNotes } from '../components/learn/ChartNotes';
import { chartStateHelp, CLOSE_MARK_HELP, ChartLegend, CloseLegend } from '../components/learn/ChartLegend';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { ChartReport } from '../components/ChartReport';
import { DrillLink } from '../components/spotdrill/DrillLink';
import { reportForOpening } from '../lib/chart-report';
import { ChartHeader, PreflopShell } from '../components/preflop/PreflopShell';
import { useCountUp } from '../shell/useCountUp';
import { HandDetailPanel, HandDetailSheet, type HandSpot } from '../components/HandDetailSheet';
import { BasicsEntry } from '../components/basics/BasicsEntry';
import { HandPlayEntry } from '../components/handplay/HandPlayEntry';
import { SpotsEntry } from '../components/spots/SpotsEntry';
import { PreflopMatrix } from '../components/PreflopMatrix';
import { SeatSelectorNotes, SeatSelectorTable } from '../components/SeatSelector';
import { TableSizeSwitch, tableSizeWord } from '../components/table/TableSizeSwitch';
import { findOpenChart, listOpenSizes } from '../lib/charts';
import { returnTo } from '../lib/basics-entry';
import { closeThresholdOf, hasCloseHands } from '../lib/close-mark';
import { chartEvMax, chartHasEv, openingHandEv, type ChartView } from '../lib/ev-view';
import { useChartView } from '../lib/ev-view-store';
import { useStoredChartStyle } from '../components/preflop/useStoredChartStyle';
import type { ChartStyle } from '../lib/chart-style';
import { ChartStyleLine, EvViewToggle } from '../components/preflop/EvViewToggle';
import { explainSeat } from '../lib/explain';
import {
  learnFormat,
  loadLearnPrefs,
  prefsWithFormat,
  saveLearnPrefs,
  type LearnPrefs,
} from '../lib/learn-prefs';
import {
  formatPercent,
  getSeatInfo,
  openingPercentage,
  seatOpeningShares,
  seatPhrase,
  type AnyOpeningSeat,
} from '../lib/preflop';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { routeHref } from '../shell/routes';
import { useReportShownFormat } from '../shell/shown-format';
import { useMediaQuery } from '../shell/useMediaQuery';
import { usePageTitle } from '../shell/usePageTitle';
import { spotMode } from '../lib/spot-modes';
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

/** The wanted raise size if this seat has a chart for it, otherwise the nearest thing on offer. */
function sizeToShow(sizes: readonly number[], wanted: number): number {
  if (sizes.length === 0 || sizes.includes(wanted)) return wanted;
  return sizes.includes(DEFAULT_OPEN_SIZE_BB) ? DEFAULT_OPEN_SIZE_BB : sizes[0];
}

/** The opening charts: pick a table, a seat and a raise size, read the grid, tap a hand for detail. */
export function LearnScreen() {
  usePageTitle(spotMode('opening').label);
  const [prefs, setPrefs] = useState<LearnPrefs>(loadLearnPrefs);
  const format = learnFormat(prefs);
  const dataset = useOpeningDataset(format);
  const [showExact, setShowExact] = useState(false);
  const [chartView, setChartView] = useChartView();
  const [chartStyle, setChartStyle] = useStoredChartStyle();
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
      current="opening"
      settings={
        <div className="pf-settings-row">
          <TableSizeSwitch
            name="learn-table-size"
            format={format}
            onChange={(next) => setPrefs(prefsWithFormat(prefs, next))}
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
      table={
        <SeatSelectorTable
          isLegendHidden
          format={format}
          seat={seat}
          onSelect={(next) => setPrefs({ ...prefs, seat: next })}
          detail={(option) => shares.get(option)}
        />
      }
      about={
        <>
          <section aria-label="Seat" className="pf-seat-blurb">
            <SeatSelectorNotes format={format} seat={seat} />
          </section>
          <p className="learn-lede">
            Charts in a {tableSizeWord(format)} cash game with 100 big blinds each.
          </p>
          <BasicsEntry
            screen="learn"
            variant="button"
            fill
            helper="Seats, and how to read this chart."
            onOpen={returnTo('/learn', 'the charts')}
          />
          <SpotsEntry variant="button" fill helper="Eight situations after the flop, with the answer." />
          <HandPlayEntry fill helper="Follow one six-player hand seat by seat." />
        </>
      }
      {...chartParts({
        isLoading: dataset === null,
        chart,
        format,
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
        view: chartView,
        onView: setChartView,
        chartStyle,
        onChartStyle: setChartStyle,
      })}
      detail={hasPanel ? <HandDetailPanel hand={selectedHand} frequencies={frequencies} spot={spot} /> : null}
      notes={
        <>
          {chart && <ChartNotes chart={chart} />}
          <SeatNotes
            seat={seat}
            format={format}
            chartStyle={chartStyle}
            hasCloseMark={chart ? hasCloseHands(chart.hands) : false}
          />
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
  format: TableFormat;
  seat: AnyOpeningSeat;
  openSizeBb: number;
  showExact: boolean;
  onShowExact: (showExact: boolean) => void;
  selectedHand: string | null;
  opensDialog: boolean;
  onSelectHand: (hand: string, cell: HTMLButtonElement) => void;
  /** The placeholder line, shown under the grid beside the switch. */
  notice: ReactNode;
  view: ChartView;
  onView: (view: ChartView) => void;
  chartStyle: ChartStyle;
  onChartStyle: (style: ChartStyle) => void;
}

/** A share as the headline figure: whole numbers, "<1%" for a tiny share. */
function headlinePercent(pct: number): string {
  return pct > 0 && pct < 1 ? '<1%' : `${Math.round(pct)}%`;
}

/** The same bar as the charts after a raise: how the 169 hands split between raising and folding. */
function ShareBar({ chart }: { chart: PreflopChart }) {
  const pct = Math.min(100, Math.max(0, openingPercentage(chart)));
  return (
    <div className="vr-totals">
      <p className="eyebrow">Across all the starting hands</p>
      <div className="vr-totals-bar" aria-hidden="true">
        <i className="vr-fill" data-action="raise" style={{ flexBasis: `${pct}%` }} />
        <i className="vr-fill" data-action="fold" style={{ flexBasis: `${100 - pct}%` }} />
      </div>
    </div>
  );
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
  format,
  seat,
  openSizeBb,
  showExact,
  onShowExact,
  selectedHand,
  opensDialog,
  onSelectHand,
  notice,
  view,
  onView,
  chartStyle,
  onChartStyle,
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
  const cells = Object.values(chart.hands).map(openingHandEv);
  const hasEv = chartHasEv(cells);
  const evShown = hasEv && view === 'ev';
  return {
    header: (
      <ChartHeader
        heading={<RaiseShare seat={seat} chart={chart} />}
        summary={<p className="pf-summary">{sizeSummary(seat, openSizeBb, chart.raiseLabel)}</p>}
        legend={evShown ? null : <><ShareBar chart={chart} /><ChartLegend showExact={showExact} chartStyle={chartStyle} /></>}
        view={
          <EvViewToggle
            view={view}
            onChange={onView}
            available={hasEv}
            chartStyle={chartStyle}
            onChartStyle={onChartStyle}
          />
        }
        line={<ChartStyleLine chartStyle={chartStyle} view={view} />}
        drill={<DrillLink chartId={chart.id} />}
        report={
          <ChartReport
            buildReport={() =>
              reportForOpening({
                format,
                openSizeBb,
                seatPhrase: seatPhrase(seat),
                hand: selectedHand,
                url: window.location.href,
              })
            }
          />
        }
      />
    ),
    grid: (
      <PreflopMatrix
        evView={evShown ? { max: chartEvMax(cells) } : undefined}
        hands={chart.hands}
        showExact={showExact}
        chartStyle={chartStyle}
        selectedHand={selectedHand}
        opensDialog={opensDialog}
        onSelectHand={onSelectHand}
        closeThresholdBb={hasClose ? closeThresholdOf(chart) : undefined}
      />
    ),
    foot: (
      <div className="learn-chart-foot">
        {evShown || chartStyle === 'simplified' ? (
          <span />
        ) : (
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
        )}
        {hasClose && <CloseLegend thresholdBb={closeThresholdOf(chart)} />}
        {notice}
      </div>
    ),
  };
}

interface SeatNotesProps {
  chartStyle: ChartStyle;
  seat: AnyOpeningSeat;
  format: TableFormat;
  /** True when the chart on screen has close-decision marks to explain. */
  hasCloseMark: boolean;
}

function SeatNotes({ seat, format, chartStyle, hasCloseMark }: SeatNotesProps) {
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
          hand by its two ranks: the row gives one card and the column the other. {chartStateHelp(chartStyle)}
          {hasCloseMark && ` ${CLOSE_MARK_HELP}`}
        </p>
      </section>
    </div>
  );
}
