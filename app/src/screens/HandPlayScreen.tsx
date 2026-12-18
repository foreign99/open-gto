import type { TableFormat } from '@schema/preflop.types';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { HandChart } from '../components/handplay/HandChart';
import { HandPicked } from '../components/handplay/HandPicked';
import { HandSeats } from '../components/handplay/HandSeats';
import { HandSpot } from '../components/handplay/HandSpot';
import { HandTypes } from '../components/handplay/HandTypes';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { useStoredChartStyle } from '../components/preflop/useStoredChartStyle';
import { TableSizeSwitch } from '../components/table/TableSizeSwitch';
import { SpotTypeLinks } from '../components/vsraise/SpotTypeLinks';
import { WalkTable } from '../components/walk/WalkTable';
import { useWalkSource } from '../components/walk/useWalkSource';
import { chartEvMax, chartHasEv, openingHandEv, type EvMap } from '../lib/ev-view';
import { useChartView } from '../lib/ev-view-store';
import {
  actionsFromCodes,
  buildWalkQuery,
  codesOf,
  DEFAULT_WALK_SIZE_BB,
  leadsToNoChart,
  parseWalkQuery,
  playHand,
  sizesWithoutChart,
  walkSizes,
  type PlayAction,
  type PlaySource,
  type WalkQuery,
} from '../lib/hand-play';
import { playTableView } from '../lib/hand-play-view';
import { handTypeById } from '../lib/hand-types';
import { learnFormat, loadLearnPrefs, saveFormatPref } from '../lib/learn-prefs';
import { spotMode } from '../lib/spot-modes';
import { seatSubject } from '../lib/vs-raise-labels';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { LIBRARY_PARAM, routeHref } from '../shell/routes';
import { useReportShownFormat } from '../shell/shown-format';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/hand-play.css';
import '../styles/learn.css';
import '../styles/vs-raise.css';
import '../styles/walk.css';

const TITLE = spotMode('library').label;
const FIRST_HAND = 'AJo';
const SIZE_OFF_HINT = 'Not solved yet. After a raise, only the 2.5bb size has charts.';

/** The line in the address. With no table size in it, the size chosen on the other screens applies. */
function readQuery(): WalkQuery {
  const hash = window.location.hash;
  const params = new URLSearchParams(hash.includes('?') ? hash.slice(hash.indexOf('?')) : '');
  if (!params.has('t')) params.set('t', learnFormat(loadLearnPrefs()) === '9max' ? '9' : '6');
  return parseWalkQuery(params.toString());
}

/**
 * Any situation: walk a preflop hand seat by seat at a six-player or nine-player table.
 * The line lives in the address, as `#/learn/library?t=6&s=2.5&a=f,f,r`.
 */
export function HandPlayScreen() {
  usePageTitle(TITLE);
  const [query, setQuery] = useState<WalkQuery>(readQuery);
  const loaded = useWalkSource(query.format, query.openSizeBb);
  useReportShownFormat(query.format);

  useEffect(() => {
    const base = routeHref('/learn', LIBRARY_PARAM);
    const onHashChange = () => {
      if (window.location.hash === base || window.location.hash.startsWith(`${base}?`)) setQuery(readQuery());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  if (loaded.status === 'loading') {
    return (
      <main className="page learn-page">
        <h1 className="learn-title">{TITLE}</h1>
        <p role="status" className="learn-hint mt-3">
          Loading charts
        </p>
      </main>
    );
  }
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
  return (
    <>
      <PlaceholderBanner dataset={loaded.dataset} className="learn-notice" />
      <Play source={loaded.source} query={query} onQuery={setQuery} />
    </>
  );
}

interface PlayProps {
  source: PlaySource;
  query: WalkQuery;
  onQuery: (query: WalkQuery) => void;
}

function Play({ source, query, onQuery }: PlayProps) {
  const { format, openSizeBb } = source;
  const [selectedHand, setSelectedHand] = useState<string | null>(FIRST_HAND);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [chartStyle, setChartStyle] = useStoredChartStyle();
  const [chartView, setChartView] = useChartView();

  const actions = useMemo(() => actionsFromCodes(query.codes), [query.codes]);
  const state = useMemo(() => playHand(source, actions), [source, actions]);
  const table = useMemo(() => playTableView(state), [state]);
  const type = typeId ? handTypeById(typeId) : undefined;
  const isDimmed = useMemo(() => (type ? (hand: string) => !type.has(hand) : undefined), [type]);
  const node = state.node;

  const lineText = buildWalkQuery(format, openSizeBb, state.actions);
  useLayoutEffect(() => {
    const base = routeHref('/learn', LIBRARY_PARAM);
    const next = `${base}?${lineText}`;
    const current = window.location.hash;
    if ((current === base || current.startsWith(`${base}?`)) && current !== next) {
      window.history.replaceState(window.history.state, '', next);
    }
  }, [lineText]);

  const setLine = useCallback(
    (next: { format?: TableFormat; openSizeBb?: number; actions: readonly PlayAction[] }) => {
      const nextFormat = next.format ?? format;
      const sizes = walkSizes(nextFormat);
      const wanted = next.openSizeBb ?? openSizeBb;
      const nextSize = sizes.includes(wanted) ? wanted : DEFAULT_WALK_SIZE_BB;
      if (next.format) saveFormatPref(nextFormat);
      setTypeId(null);
      onQuery({ format: nextFormat, openSizeBb: nextSize, codes: codesOf(next.actions) });
    },
    [format, openSizeBb, onQuery],
  );

  const pick = useCallback(
    (stepIndex: number, action: PlayAction) => {
      setLine({ actions: state.actions.slice(0, stepIndex).concat(action) });
    },
    [setLine, state.actions],
  );
  const reset = useCallback(() => setLine({ actions: [] }), [setLine]);

  const evCells = useMemo<EvMap[]>(() => {
    if (!node) return [];
    if (node.ref.kind === 'vs-raise') return Object.values(node.ref.chart.hands).map((cell) => cell.evBb);
    return Object.values(node.ref.chart.hands).map(openingHandEv);
  }, [node]);
  const hasEv = chartHasEv(evCells);
  const evMax = chartEvMax(evCells);

  const sizes = walkSizes(format);
  const sizesOff = useMemo(() => sizesWithoutChart(format, state.actions), [format, state.actions]);
  const isUnsolved = useCallback(
    (stepIndex: number, action: PlayAction) => leadsToNoChart(source, state.actions, stepIndex, action),
    [source, state.actions],
  );
  const announcement = node
    ? `${seatSubject(node.seat)} to act. ${node.title}.`
    : `${state.end?.title ?? 'The hand is over'}. ${state.end?.detail ?? ''}`;

  return (
    <main className="hp-page" data-seats={state.seats.length}>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <div className="hp-topbar">
        <h1 className="hp-title">{TITLE}</h1>
        <SpotTypeLinks base="/learn" current="library" />
        <div className="hp-settings">
          <TableSizeSwitch name="walk-table-size" format={format} onChange={(next) => setLine({ format: next, actions: [] })} />
          {sizes.length > 1 ? (
            <RaiseSizeControl
              seat="CO"
              sizes={sizes}
              openSizeBb={openSizeBb}
              unavailable={sizesOff}
              unavailableHint={SIZE_OFF_HINT}
              onChange={(next) => setLine({ openSizeBb: next, actions: state.actions })}
            />
          ) : (
            <p className="hp-size-note">Raises are to {openSizeBb}bb at this table size.</p>
          )}
        </div>
      </div>
      <div className="hp-trio">
        <div className="hp-col hp-col-left">
          <HandSeats state={state} onPick={pick} isUnsolved={isUnsolved} onStartOver={reset} />
          <HandSpot state={state} vsRaise={source.vsRaise} />
        </div>
        <div className="hp-col hp-col-mid">
          {node ? (
            <HandChart
              node={node}
              format={format}
              openSizeBb={openSizeBb}
              view={chartView}
              onView={setChartView}
              hasEv={hasEv}
              evMax={evMax}
              chartStyle={chartStyle}
              onChartStyle={setChartStyle}
              selectedHand={selectedHand}
              onSelectHand={setSelectedHand}
              isDimmed={isDimmed}
            />
          ) : (
            <section aria-labelledby="hp-over-heading" className="hp-panel hp-chart hp-over" data-kind={state.end?.kind}>
              <h2 id="hp-over-heading" className="hp-h">
                {state.end?.title}
              </h2>
              <p className="hp-note">{state.end?.detail}</p>
              <p className="hp-note">Pick a different action on any seat, or start over, to see a chart.</p>
            </section>
          )}
        </div>
        <div className="hp-col hp-col-right">
          <section aria-label="The table" className="hp-panel hp-table">
            <WalkTable view={table} />
          </section>
          {node && <HandPicked node={node} hand={selectedHand} />}
          {node && <HandTypes chart={node.ref} kind={node.kind} selected={typeId} onSelect={setTypeId} />}
        </div>
      </div>
    </main>
  );
}
