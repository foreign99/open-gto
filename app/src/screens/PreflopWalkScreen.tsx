import type { TableFormat } from '@schema/preflop.types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HandDetailPanel, type HandSpot } from '../components/HandDetailSheet';
import { PreflopMatrix } from '../components/PreflopMatrix';
import { CHART_STATE_HELP, CLOSE_MARK_HELP, ChartLegend, CloseLegend } from '../components/learn/ChartLegend';
import { ChartNotes } from '../components/learn/ChartNotes';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { TableSizeSwitch, tableSizeWord } from '../components/table/TableSizeSwitch';
import { ChartHeader, PreflopShell } from '../components/preflop/PreflopShell';
import { SeatBoxes } from '../components/walk/SeatBoxes';
import { WalkTable } from '../components/walk/WalkTable';
import { useWalkSource } from '../components/walk/useWalkSource';
import { VsRaiseGrid } from '../components/vsraise/VsRaiseGrid';
import { VsRaiseHandDetail, VsRaiseKey, VsRaiseLegendNotes, VsRaiseNotes } from '../components/vsraise/VsRaiseParts';
import { closeThresholdOf, hasCloseHands } from '../lib/close-mark';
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
import { vsRaiseNotes } from '../lib/vs-raise';
import { seatBoxes, tableView } from '../lib/walk-view';
import { LIBRARY_PARAM, routeHref } from '../shell/routes';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { usePageTitle } from '../shell/usePageTitle';
import { useMediaQuery } from '../shell/useMediaQuery';
import { useReportShownFormat } from '../shell/shown-format';
import '../styles/learn.css';
import '../styles/vs-raise.css';
import '../styles/walk.css';

/** Below this width the layout is one column, so the table settings fold away under one line. */
const ONE_COLUMN_QUERY = '(max-width: 860px)';
const TITLE = 'Preflop library';
const SEATS_INTRO = "Pick each seat's action in turn, starting with the first seat. You can change any earlier seat.";

function readQuery(): WalkQuery {
  const hash = window.location.hash;
  return parseWalkQuery(hash.includes('?') ? hash.slice(hash.indexOf('?')) : '');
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
      onQuery({ format: nextFormat, openSizeBb: nextSize, codes: codesOf(next.actions) });
    },
    [format, openSizeBb, onQuery],
  );

  const boxes = useMemo(() => seatBoxes(source, state), [source, state]);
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
      title={TITLE}
      current="library"
      sideLabel="Preflop library settings"
      chartLabel="Hand and chart"
      settings={
        <Settings
          source={source}
          onFormat={(next) => setLine({ format: next, actions: [] })}
          onSize={(next) => setLine({ openSizeBb: next, actions: state.actions })}
        />
      }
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
          legend={<HeaderLegend state={state} showExact={showExact} />}
        />
      }
      grid={<ChartGrid state={state} showExact={showExact} selectedHand={selectedHand} onSelectHand={selectHand} />}
      foot={<ChartFoot state={state} showExact={showExact} onShowExact={setShowExact} />}
      detail={
        <>
          <WalkTable view={table} />
          <HandDetailFor state={state} hand={selectedHand} source={source} />
        </>
      }
      notes={
        <>
          <ChartNotesFor source={source} state={state} />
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

/** Table size and raise size. On a phone they fold under one line so the seat list stays in view. */
function Settings({ source, onFormat, onSize }: SettingsProps) {
  const { format, openSizeBb } = source;
  const narrow = useMediaQuery(ONE_COLUMN_QUERY);
  const players = tableSizeWord(format) === 'six-player' ? 'Six' : 'Nine';
  if (!narrow) return <TableSettings source={source} onFormat={onFormat} onSize={onSize} />;
  return (
    <details className="pw-settings">
      <summary className="focus-ring">
        <span>
          {players} players, {openSizeBb}bb raises, 100 big blinds
        </span>
        <span className="pw-settings-change">Change</span>
      </summary>
      <TableSettings source={source} onFormat={onFormat} onSize={onSize} />
    </details>
  );
}

function TableSettings({ source, onFormat, onSize }: SettingsProps) {
  const { format, openSizeBb } = source;
  const sizes = walkSizes(format);
  return (
    <div className="pf-settings-row">
      <TableSizeSwitch name="walk-table-size" format={format} onChange={onFormat} />
      {sizes.length > 1 && <RaiseSizeControl seat="CO" sizes={sizes} openSizeBb={openSizeBb} onChange={onSize} />}
    </div>
  );
}

/** What the data covers, under the chart where it does not push the chart down. */
function CoverageNote({ source }: { source: WalkSource }) {
  const { format, openSizeBb } = source;
  const text = hasRaiseCharts(format, openSizeBb)
    ? 'Solved here: every opening chart, facing one raise, and the opener facing one re-raise. The small blind raises half a big blind more than the other seats. Actions the data cannot follow are greyed out.'
    : `${onlyOpeningText(format, openSizeBb).replace(/^Not solved yet. /, '')} Raising is greyed out.`;
  return <p className="learn-seat-aside pw-coverage">{text}</p>;
}

interface HeaderLegendProps {
  state: WalkState;
  showExact: boolean;
}

/** Under the heading: the legend of an opening chart, or the totals and legend of a facing-a-raise chart. */
function HeaderLegend({ state, showExact }: HeaderLegendProps) {
  const ref = state.chart;
  if (!ref) return null;
  if (ref.kind === 'open') return <ChartLegend showExact={showExact} />;
  return <VsRaiseKey chart={ref.chart} />;
}

interface ChartGridProps {
  state: WalkState;
  showExact: boolean;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
}

function ChartGrid({ state, showExact, selectedHand, onSelectHand }: ChartGridProps) {
  const ref = state.chart;
  if (!ref) return <NoChartMessage state={state} />;
  if (ref.kind === 'vs-raise') {
    return <VsRaiseGrid chart={ref.chart} selectedHand={selectedHand} onSelectHand={onSelectHand} />;
  }
  const { chart } = ref;
  return (
    <PreflopMatrix
      hands={chart.hands}
      showExact={showExact}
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
}

/** Right under the grid: the long legend lines of a facing-a-raise chart, or the exact percentages switch. */
function ChartFoot({ state, showExact, onShowExact }: ChartFootProps) {
  const ref = state.chart;
  if (!ref) return null;
  if (ref.kind === 'vs-raise') return <VsRaiseLegendNotes chart={ref.chart} />;
  const { chart } = ref;
  const hasClose = hasCloseHands(chart.hands);
  return (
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
    </div>
  );
}

/** The notes that come with the chart on screen, under it. */
function ChartNotesFor({ source, state }: { source: WalkSource; state: WalkState }) {
  const ref = state.chart;
  if (!ref) return null;
  if (ref.kind === 'vs-raise') {
    return <VsRaiseNotes notes={source.vsRaise ? vsRaiseNotes(source.vsRaise, ref.chart.id) : []} />;
  }
  const hasClose = hasCloseHands(ref.chart.hands);
  return (
    <>
      <p className="learn-notes-text">
        {CHART_STATE_HELP}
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
