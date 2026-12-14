import type { TableFormat } from '@schema/preflop.types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HandDetailPanel, type HandSpot } from '../components/HandDetailSheet';
import { PreflopMatrix } from '../components/PreflopMatrix';
import { chartStateHelp, CLOSE_MARK_HELP, ChartLegend, CloseLegend } from '../components/learn/ChartLegend';
import { ChartNotes } from '../components/learn/ChartNotes';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { TableSizeSwitch } from '../components/table/TableSizeSwitch';
import { ChartReport } from '../components/ChartReport';
import { DrillLink } from '../components/spotdrill/DrillLink';
import { canDrillChart } from '../lib/drill-spot';
import { reportForAnySituation } from '../lib/chart-report';
import { ChartHeader, PreflopShell } from '../components/preflop/PreflopShell';
import { ReviewNote } from '../components/vsraise/ReviewNote';
import { SeatBoxes } from '../components/walk/SeatBoxes';
import { WalkTable } from '../components/walk/WalkTable';
import { useWalkSource } from '../components/walk/useWalkSource';
import { VsRaiseGrid } from '../components/vsraise/VsRaiseGrid';
import { VsRaiseHandDetail, VsRaiseKey, VsRaiseLegendNotes, VsRaiseNotes } from '../components/vsraise/VsRaiseParts';
import { closeThresholdOf, hasCloseHands } from '../lib/close-mark';
import { chartEvMax, chartHasEv, openingHandEv, type EvMap } from '../lib/ev-view';
import { useChartView } from '../lib/ev-view-store';
import { useStoredChartStyle } from '../components/preflop/useStoredChartStyle';
import type { ChartStyle } from '../lib/chart-style';
import { ChartStyleLine, EvViewToggle } from '../components/preflop/EvViewToggle';
import {
  actionsFromCodes,
  buildWalkQuery,
  codesOf,
  hasRaiseCharts,
  onlyOpeningText,
  parseWalkQuery,
  walkLine,
  walkSizes,
  type WalkAction,
  type WalkQuery,
  type WalkSource,
  type WalkState,
} from '../lib/preflop-walk';
import { learnFormat, loadLearnPrefs, saveFormatPref } from '../lib/learn-prefs';
import { spotMode } from '../lib/spot-modes';
import { vsRaiseNotes } from '../lib/vs-raise';
import { seatBoxes, tableView } from '../lib/walk-view';
import { LIBRARY_PARAM, routeHref } from '../shell/routes';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { usePageTitle } from '../shell/usePageTitle';
import { useReportShownFormat } from '../shell/shown-format';
import '../styles/learn.css';
import '../styles/vs-raise.css';
import '../styles/walk.css';

const TITLE = spotMode('library').label;
const SEATS_INTRO = "Pick each seat's action in turn, starting with the first seat. You can change any earlier seat.";

/** The line in the address. With no table size in it, the size chosen on the other screens applies. */
function readQuery(): WalkQuery {
  const hash = window.location.hash;
  const params = new URLSearchParams(hash.includes('?') ? hash.slice(hash.indexOf('?')) : '');
  if (!params.has('t')) params.set('t', learnFormat(loadLearnPrefs()) === '9max' ? '9' : '6');
  return parseWalkQuery(params.toString());
}

function Loading() {
  return (
    <main className="page learn-page">
      <h1 className="learn-title">{TITLE}</h1>
      <p role="status" className="learn-hint mt-3">
        Loading charts
      </p>
    </main>
  );
}

/**
 * Walk a hand seat by seat: pick each seat's action and the next seat's chart appears, until the
 * line reaches a chart for facing a raise or a re-raise. The line lives in the address, as
 * `#/learn/library?t=6&s=2.5&a=f,f,r`.
 */
export function PreflopWalkScreen() {
  usePageTitle(TITLE);
  const [query, setQuery] = useState<WalkQuery>(readQuery);
  const loaded = useWalkSource(query.format, query.openSizeBb);
  useReportShownFormat(query.format);

  useEffect(() => {
    const onHashChange = () => setQuery(readQuery());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (loaded.status === 'loading') return <Loading />;
  if (loaded.status === 'error') {
    return (
      <main className="page learn-page">
        <h1 className="learn-title">{TITLE}</h1>
        <div className="learn-unavailable panel mt-4" role="alert">
          <p className="learn-unavailable-title">The charts did not load</p>
          <p className="learn-hint">Check your connection and try again.</p>
          <button type="button" onClick={loaded.retry} className="practise-btn btn-quiet focus-ring mt-3 px-4">
            Try again
          </button>
        </div>
      </main>
    );
  }
  return <Walk source={loaded.source} dataset={loaded.dataset} query={query} onQuery={setQuery} />;
}

interface WalkProps {
  source: WalkSource;
  dataset: Parameters<typeof PlaceholderBanner>[0]['dataset'];
  query: WalkQuery;
  onQuery: (query: WalkQuery) => void;
}

function Walk({ source, dataset, query, onQuery }: WalkProps) {
  const { format, openSizeBb } = source;
  const state = useMemo(() => walkLine(source, actionsFromCodes(query.codes)), [source, query.codes]);
  const [announcement, setAnnouncement] = useState('');
  const [picked, setPicked] = useState<{ chartKey: string; hand: string } | null>(null);
  const [showExact, setShowExact] = useState(false);
  const rowRef = useRef<HTMLDivElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const focusPending = useRef(false);

  // Keep the address on the part of the line the data can follow.
  const lineText = buildWalkQuery(format, openSizeBb, state.actions);
  useEffect(() => {
    window.history.replaceState(window.history.state, '', `${routeHref('/learn', LIBRARY_PARAM)}?${lineText}`);
  }, [lineText]);

  useEffect(() => {
    if (!focusPending.current) return;
    focusPending.current = false;
    setAnnouncement(state.message && state.status !== 'ended' && state.status !== 'not-solved' ? `${state.heading} ${state.message}` : state.heading);
    const first = rowRef.current?.querySelector<HTMLButtonElement>('.pw-step[data-acting] [data-walk-action]');
    (first ?? headingRef.current)?.focus();
  }, [state]);

  const setLine = useCallback(
    (next: { format?: TableFormat; openSizeBb?: number; actions: readonly WalkAction[] }) => {
      const nextFormat = next.format ?? format;
      const sizes = walkSizes(nextFormat);
      const wanted = next.openSizeBb ?? openSizeBb;
      const nextSize = sizes.includes(wanted) ? wanted : 2.5;
      focusPending.current = true;
      if (next.format) saveFormatPref(nextFormat);
      onQuery({ format: nextFormat, openSizeBb: nextSize, codes: codesOf(next.actions) });
    },
    [format, openSizeBb, onQuery],
  );

  const boxes = useMemo(() => seatBoxes(source, state), [source, state]);
  const [chartView, setChartView] = useChartView();
  const [chartStyle, setChartStyle] = useStoredChartStyle();
  const evCells = evCellsOf(state);
  const hasEv = chartHasEv(evCells);
  const evShown = hasEv && chartView === 'ev';
  const evMax = chartEvMax(evCells);
  const table = useMemo(() => tableView(source, state), [source, state]);

  // A pick at an earlier seat changes that seat's action and drops everything after it.
  const onPick = (actionIndex: number, action: WalkAction) => {
    if (state.actions[actionIndex] === action) return;
    setLine({ actions: [...state.actions.slice(0, actionIndex), action] });
  };
  const onStartOver = () => setLine({ actions: [] });

  const chartKey = state.chart ? state.chart.chart.id : '';
  const selectedHand = picked && picked.chartKey === chartKey ? picked.hand : null;
  const selectHand = (hand: string) => setPicked({ chartKey, hand });

  return (
    <PreflopShell
      current="library"
      sideLabel="Preflop library settings"
      chartLabel="Hand and chart"
      settings={
        <TableSettings
          source={source}
          onFormat={(next) => setLine({ format: next, actions: [] })}
          onSize={(next) => setLine({ openSizeBb: next, actions: state.actions })}
        />
      }
      table={<WalkTable view={table} />}
      controls={
        <div ref={rowRef} className="learn-section pw-row-area">
          <SeatBoxes boxes={boxes} onPick={onPick} onStartOver={onStartOver} intro={SEATS_INTRO} />
        </div>
      }
      header={
        <ChartHeader
          heading={
            <>
              <h2 ref={headingRef} tabIndex={-1} className="pf-heading pw-heading">
                {state.heading}
              </h2>
              <p role="status" aria-live="polite" className="sr-only">
                {announcement}
              </p>
            </>
          }
          legend={evShown ? null : <HeaderLegend state={state} showExact={showExact} chartStyle={chartStyle} />}
          note={state.chart?.kind === 'vs-raise' ? <ReviewNote /> : null}
          view={
            state.chart ? (
              <EvViewToggle
                view={chartView}
                onChange={setChartView}
                available={hasEv}
                chartStyle={chartStyle}
                onChartStyle={setChartStyle}
              />
            ) : null
          }
          line={state.chart ? <ChartStyleLine chartStyle={chartStyle} view={chartView} /> : null}
          drill={state.chart && canDrillChart(state.chart) ? <DrillLink chartId={state.chart.chart.id} /> : null}
          report={
            <ChartReport
              buildReport={() =>
                reportForAnySituation({
                  format,
                  openSizeBb,
                  heading: state.heading,
                  hand: selectedHand,
                  url: window.location.href,
                })
              }
            />
          }
        />
      }
      grid={
        <ChartGrid
          state={state}
          showExact={showExact}
          chartStyle={chartStyle}
          selectedHand={selectedHand}
          onSelectHand={selectHand}
          evMax={evShown ? evMax : null}
        />
      }
      foot={<ChartFoot
          state={state}
          showExact={showExact}
          onShowExact={setShowExact}
          evShown={evShown}
          chartStyle={chartStyle}
        />}
      detail={state.chart ? <HandDetailFor state={state} hand={selectedHand} source={source} /> : null}
      notes={
        <>
          <ChartNotesFor source={source} state={state} chartStyle={chartStyle} />
          <CoverageNote source={source} />
          <PlaceholderBanner dataset={dataset} className="learn-notice" />
        </>
      }
    />
  );
}

interface SettingsProps {
  source: WalkSource;
  onFormat: (f: TableFormat) => void;
  onSize: (bb: number) => void;
}

/** Table size, and the raise size where the table has more than one. */
function TableSettings({ source, onFormat, onSize }: SettingsProps) {
  const { format, openSizeBb } = source;
  const sizes = walkSizes(format);
  return (
    <div className="pf-settings-row">
      <TableSizeSwitch name="walk-table-size" format={format} onChange={onFormat} />
      {sizes.length > 1 ? (
        <RaiseSizeControl seat="CO" sizes={sizes} openSizeBb={openSizeBb} onChange={onSize} />
      ) : (
        <p className="pf-size-note">Raises are to {openSizeBb} big blinds at this table size.</p>
      )}
    </div>
  );
}

/** What the data covers, under the chart where it does not push the chart down. */
function CoverageNote({ source }: { source: WalkSource }) {
  const { format, openSizeBb } = source;
  const text = hasRaiseCharts(format, openSizeBb)
    ? 'Solved here: every opening chart, facing one raise, and the opener facing one re-raise. The small blind raises half a big blind more than the other seats. Actions the data cannot follow are grayed out.'
    : `${onlyOpeningText(format, openSizeBb).replace(/^Not solved yet. /, '')} Raising is grayed out.`;
  return <p className="learn-seat-aside pw-coverage">{text}</p>;
}

interface HeaderLegendProps {
  state: WalkState;
  showExact: boolean;
  chartStyle: ChartStyle;
}

/** Under the heading: the legend of an opening chart, or the totals and legend of a facing-a-raise chart. */
function HeaderLegend({ state, showExact, chartStyle }: HeaderLegendProps) {
  const ref = state.chart;
  if (!ref) return null;
  if (ref.kind === 'open') return <ChartLegend showExact={showExact} chartStyle={chartStyle} />;
  return <VsRaiseKey chart={ref.chart} />;
}

/** The EV of every hand on the chart on screen, for the EV view and its scale. */
function evCellsOf(state: WalkState): EvMap[] {
  const ref = state.chart;
  if (!ref) return [];
  if (ref.kind === 'vs-raise') return Object.values(ref.chart.hands).map((cell) => cell.evBb);
  return Object.values(ref.chart.hands).map(openingHandEv);
}

interface ChartGridProps {
  state: WalkState;
  showExact: boolean;
  chartStyle: ChartStyle;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
  /** The top of the EV scale when the chart is drawn as EV; null for the strategy view. */
  evMax: number | null;
}

function ChartGrid({ state, showExact, chartStyle, selectedHand, onSelectHand, evMax }: ChartGridProps) {
  const ref = state.chart;
  if (!ref) return <NoChartMessage state={state} />;
  if (ref.kind === 'vs-raise') {
    return (
      <VsRaiseGrid
        chart={ref.chart}
        selectedHand={selectedHand}
        onSelectHand={onSelectHand}
        evView={evMax === null ? undefined : { max: evMax, decimals: 1 }}
        chartStyle={chartStyle}
      />
    );
  }
  const { chart } = ref;
  return (
    <PreflopMatrix
      hands={chart.hands}
      showExact={showExact}
      chartStyle={chartStyle}
      evView={evMax === null ? undefined : { max: evMax }}
      selectedHand={selectedHand}
      opensDialog={false}
      onSelectHand={(hand) => onSelectHand(hand)}
      selectsOnFocus
      closeThresholdBb={hasCloseHands(chart.hands) ? closeThresholdOf(chart) : undefined}
    />
  );
}

interface ChartFootProps {
  state: WalkState;
  showExact: boolean;
  onShowExact: (value: boolean) => void;
  evShown: boolean;
  chartStyle: ChartStyle;
}

/** Right under the grid: the long legend lines of a facing-a-raise chart, or the exact percentages switch. */
function ChartFoot({ state, showExact, onShowExact, evShown, chartStyle }: ChartFootProps) {
  const ref = state.chart;
  if (!ref) return null;
  if (ref.kind === 'vs-raise') return <VsRaiseLegendNotes chart={ref.chart} />;
  const { chart } = ref;
  const hasClose = hasCloseHands(chart.hands);
  return (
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
    </div>
  );
}

/** The notes that come with the chart on screen, under it. */
function ChartNotesFor({ source, state, chartStyle }: { source: WalkSource; state: WalkState; chartStyle: ChartStyle }) {
  const ref = state.chart;
  if (!ref) return null;
  if (ref.kind === 'vs-raise') {
    return <VsRaiseNotes notes={source.vsRaise ? vsRaiseNotes(source.vsRaise, ref.chart.id) : []} />;
  }
  const hasClose = hasCloseHands(ref.chart.hands);
  return (
    <>
      <p className="learn-notes-text">
        {chartStateHelp(chartStyle)}
        {hasClose && ` ${CLOSE_MARK_HELP}`}
      </p>
      <ChartNotes chart={ref.chart} />
    </>
  );
}

function NoChartMessage({ state }: { state: WalkState }) {
  const back = 'Change an earlier seat action above to go back, or start over to try another line.';
  return (
    <div className="learn-unavailable panel pw-message">
      {state.status === 'held' && <p className="learn-unavailable-title">{state.message}</p>}
      {state.status === 'held' && state.detail && <p className="learn-hint">{state.detail}</p>}
      {state.status === 'no-chart' && <p className="learn-hint">{state.message}</p>}
      {(state.status === 'ended' || state.status === 'not-solved') && <p className="learn-hint">{back}</p>}
    </div>
  );
}

function HandDetailFor({ state, hand, source }: { state: WalkState; hand: string | null; source: WalkSource }) {
  const ref = state.chart;
  if (!ref) return null;
  if (ref.kind === 'vs-raise') return <VsRaiseHandDetail chart={ref.chart} hand={hand} />;
  const spot: HandSpot = {
    format: source.format,
    seat: ref.chart.heroSeat as HandSpot['seat'],
    openSizeBb: source.openSizeBb,
    raiseLabel: ref.chart.raiseLabel,
    closeThresholdBb: closeThresholdOf(ref.chart),
  };
  return <HandDetailPanel hand={hand} frequencies={hand ? (ref.chart.hands[hand] ?? null) : null} spot={spot} />;
}
