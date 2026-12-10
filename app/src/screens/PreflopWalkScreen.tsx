import type { TableFormat } from '@schema/preflop.types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HandDetailPanel, type HandSpot } from '../components/HandDetailSheet';
import { PreflopMatrix } from '../components/PreflopMatrix';
import { CHART_STATE_HELP, CLOSE_MARK_HELP, ChartLegend, CloseLegend } from '../components/learn/ChartLegend';
import { ChartNotes } from '../components/learn/ChartNotes';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { TableSizeSwitch, tableSizeWord } from '../components/table/TableSizeSwitch';
import { SeatBoxes } from '../components/walk/SeatBoxes';
import { WalkTable } from '../components/walk/WalkTable';
import { useWalkSource } from '../components/walk/useWalkSource';
import { SpotTypeLinks } from '../components/vsraise/SpotTypeLinks';
import { VsRaiseGrid } from '../components/vsraise/VsRaiseGrid';
import { VsRaiseHandDetail, VsRaiseLegend, VsRaiseNotes, VsRaiseTotals } from '../components/vsraise/VsRaiseParts';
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

/** From this width the hand detail sits beside the chart, as on the other chart screens. */
const PANEL_QUERY = '(min-width: 1281px)';
/** Below this width the layout is one column, so the table settings fold away under one line. */
const ONE_COLUMN_QUERY = '(max-width: 860px)';
const TITLE = 'Preflop library';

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
  const hasPanel = useMediaQuery(PANEL_QUERY);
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
    <main className="page learn-page">
      <div className="learn-layout pw-layout">
        <Settings
          source={source}
          onFormat={(next) => setLine({ format: next, actions: [] })}
          onSize={(next) => setLine({ openSizeBb: next, actions: state.actions })}
        />
        <div ref={rowRef} className="pw-row-area">
          <SeatBoxes boxes={boxes} onPick={onPick} onStartOver={onStartOver} />
        </div>
        <div className="pw-table-area">
          <WalkTable view={table} />
        </div>
        <section aria-label="Hand and chart" className="learn-chart pw-chart">
          <h2 ref={headingRef} tabIndex={-1} className="pw-heading">
            {state.heading}
          </h2>
          <p role="status" aria-live="polite" className="sr-only">
            {announcement}
          </p>
          <ChartArea
            source={source}
            state={state}
            selectedHand={selectedHand}
            onSelectHand={selectHand}
            showDetail={!hasPanel}
          />
          <PlaceholderBanner dataset={dataset} className="learn-notice" />
        </section>
        {hasPanel && state.chart && (
          <div className="learn-detail pw-detail-area">
            <HandDetailFor state={state} hand={selectedHand} source={source} />
          </div>
        )}
      </div>
    </main>
  );
}

interface SettingsProps {
  source: WalkSource;
  onFormat: (f: TableFormat) => void;
  onSize: (bb: number) => void;
}

function Settings({ source, onFormat, onSize }: SettingsProps) {
  const { format, openSizeBb } = source;
  const oneColumn = useMediaQuery(ONE_COLUMN_QUERY);
  const players = tableSizeWord(format) === 'six-player' ? 'Six' : 'Nine';
  return (
    <section aria-label="Preflop library settings" className="learn-inspector panel">
      <h1 className="learn-title">{TITLE}</h1>
      <p className="learn-lede">
        Pick each seat's action in turn, starting with the first seat. The next seat's chart appears,
        until you reach a chart for facing a raise or a re-raise. You can change any earlier seat.
      </p>
      <div className="learn-section">
        <SpotTypeLinks base="/learn" current="library" />
      </div>
      {oneColumn ? (
        <details className="learn-section pw-settings">
          <summary className="focus-ring">
            <span>
              {players} players, {openSizeBb}bb raises, 100 big blinds
            </span>
            <span className="pw-settings-change">Change</span>
          </summary>
          <TableSettings source={source} onFormat={onFormat} onSize={onSize} />
        </details>
      ) : (
        <>
          <p className="learn-seat-aside">{players} players, 100 big blinds each.</p>
          <TableSettings source={source} onFormat={onFormat} onSize={onSize} />
        </>
      )}
    </section>
  );
}

function TableSettings({ source, onFormat, onSize }: SettingsProps) {
  const { format, openSizeBb } = source;
  const sizes = walkSizes(format);
  return (
    <>
      <div className="learn-section">
        <TableSizeSwitch name="walk-table-size" format={format} onChange={onFormat} />
      </div>
      {sizes.length > 1 && (
        <div className="learn-section">
          <RaiseSizeControl seat="CO" sizes={sizes} openSizeBb={openSizeBb} onChange={onSize} />
          <p className="learn-seat-aside">The small blind raises half a big blind more.</p>
        </div>
      )}
      <div className="learn-section">
        <p className="learn-seat-aside">
          {hasRaiseCharts(format, openSizeBb)
            ? 'Solved here: every opening chart, facing one raise, and the opener facing one re-raise. Actions the data cannot follow are greyed out. Select one to see why.'
            : `${onlyOpeningText(format, openSizeBb).replace(/^Not solved yet\. /, '')} Raising is greyed out.`}
        </p>
      </div>
    </>
  );
}

interface ChartAreaProps {
  source: WalkSource;
  state: WalkState;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
  showDetail: boolean;
}

function ChartArea({ source, state, selectedHand, onSelectHand, showDetail }: ChartAreaProps) {
  const [showExact, setShowExact] = useState(false);
  const ref = state.chart;
  if (!ref) return <NoChartMessage state={state} />;
  return (
    <>
      {ref.kind === 'open' ? (
        <OpenChart
          chart={ref.chart}
          showExact={showExact}
          onShowExact={setShowExact}
          selectedHand={selectedHand}
          onSelectHand={onSelectHand}
        />
      ) : (
        <>
          <div className="vr-grid-wrap">
            <VsRaiseGrid chart={ref.chart} selectedHand={selectedHand} onSelectHand={onSelectHand} />
          </div>
          <div className="vr-legend-wrap">
            <VsRaiseLegend chart={ref.chart} />
          </div>
          <div className="vr-totals-wrap">
            <VsRaiseTotals chart={ref.chart} />
          </div>
          <div className="vr-notes-wrap">
            <VsRaiseNotes notes={source.vsRaise ? vsRaiseNotes(source.vsRaise, ref.chart.id) : []} />
          </div>
        </>
      )}
      {showDetail && <HandDetailFor state={state} hand={selectedHand} source={source} />}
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

type OpenChartRef = Extract<NonNullable<WalkState['chart']>, { kind: 'open' }>['chart'];

interface OpenChartProps {
  chart: OpenChartRef;
  showExact: boolean;
  onShowExact: (value: boolean) => void;
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
}

function OpenChart({ chart, showExact, onShowExact, selectedHand, onSelectHand }: OpenChartProps) {
  const hasClose = hasCloseHands(chart.hands);
  return (
    <>
      <div className="learn-chart-head">
        <ChartLegend showExact={showExact} />
      </div>
      <PreflopMatrix
        hands={chart.hands}
        showExact={showExact}
        selectedHand={selectedHand}
        opensDialog={false}
        onSelectHand={(hand) => onSelectHand(hand)}
        selectsOnFocus
        closeThresholdBb={hasClose ? closeThresholdOf(chart) : undefined}
      />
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
      <p className="learn-notes-text">
        {CHART_STATE_HELP}
        {hasClose && ` ${CLOSE_MARK_HELP}`}
      </p>
      <ChartNotes chart={chart} />
    </>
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
