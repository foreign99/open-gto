import type { TableFormat } from '@schema/preflop.types';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ChartReport } from '../components/ChartReport';
import { ActionTiles, type Tile } from '../components/frame/ActionTiles';
import { ChartFrame, OneLayout } from '../components/frame/ChartFrame';
import { Bar, Section, SidePanel } from '../components/frame/PanelParts';
import { CHART_HELP, ChartGrid, chartEvCells, chartLegend } from '../components/frame/ChartGrid';
import { LineStrip } from '../components/frame/LineStrip';
import { SetupChip, type SpotMenuItem } from '../components/frame/SetupChip';
import { ViewSwitches } from '../components/frame/ViewSwitches';
import { HandNotes } from '../components/handplay/HandNotes';
import { HandPicked } from '../components/handplay/HandPicked';
import { HandTypes } from '../components/handplay/HandTypes';
import { RaiseSizeControl } from '../components/learn/RaiseSizeControl';
import { useStoredChartStyle } from '../components/preflop/useStoredChartStyle';
import { DrillLink } from '../components/spotdrill/DrillLink';
import { TableSizeSwitch } from '../components/table/TableSizeSwitch';
import { SpotTypeLinks } from '../components/vsraise/SpotTypeLinks';
import { useWalkSource } from '../components/walk/useWalkSource';
import { actionKind } from '../lib/action-kind';
import { reportForAnySituation, reportForOpening, reportForRaise } from '../lib/chart-report';
import { canDrillChart } from '../lib/drill-spot';
import { chartEvMax, chartHasEv, type EvMap } from '../lib/ev-view';
import { useChartView } from '../lib/ev-view-store';
import {
  actionStats,
  exploreMatchup,
  facingOpenLine,
  firstToActLine,
  lineForHeldChartId,
  lineForChart,
  libraryStrip,
  spotShortcuts,
  type SpotShortcut,
} from '../lib/hand-line';
import {
  actionsFromCodes,
  buildWalkQuery,
  codesOf,
  DEFAULT_WALK_SIZE_BB,
  parseWalkQuery,
  playHand,
  sizesWithoutChart,
  walkSizes,
  type PlayAction,
  type PlaySource,
  type PlayState,
  type WalkQuery,
} from '../lib/hand-play';
import { bb, spotFigures } from '../lib/hand-play-view';
import { handTypeById } from '../lib/hand-types';
import { learnFormat, loadLearnPrefs, saveFormatPref, saveLearnPrefs } from '../lib/learn-prefs';
import { openingSeats, seatPhrase, type AnyOpeningSeat } from '../lib/preflop';
import { spotMode, type SpotKind } from '../lib/spot-modes';
import { getVsRaiseChart, situationsWithCharts, vsRaiseReviewNote } from '../lib/vs-raise';
import { seatSubject } from '../lib/vs-raise-labels';
import { settlePick } from '../lib/vs-raise-view';
import { findVsRaiseChart } from '../lib/vs-raise';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { LIBRARY_PARAM, routeHref, vsRaiseParam } from '../shell/routes';
import { useReportShownFormat } from '../shell/shown-format';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/frame.css';
import '../styles/learn.css';
import '../styles/vs-raise.css';

const FIRST_HAND = 'AJo';
const SIZE_OFF_HINT = 'Not solved yet. After a raise, only the 2.5bb size has charts.';
const NINE_IN_REVIEW = 'Nine-player charts for this view are in review.';

/** The screens that share this layout: the three tabs of Learn. */
export type PlayMode = SpotKind;

/** The line of the screen. `codes` is null until a hand has been played: the tab then starts on its own spot. */
interface ScreenQuery {
  format: TableFormat;
  openSizeBb: number;
  codes: string[] | null;
}

function libraryQuery(): WalkQuery {
  const hash = window.location.hash;
  const params = new URLSearchParams(hash.includes('?') ? hash.slice(hash.indexOf('?')) : '');
  if (!params.has('t')) params.set('t', learnFormat(loadLearnPrefs()) === '9max' ? '9' : '6');
  return parseWalkQuery(params.toString());
}

function readQuery(mode: PlayMode): ScreenQuery {
  if (mode === 'library') return libraryQuery();
  if (mode === 'raise') return { format: '6max', openSizeBb: DEFAULT_WALK_SIZE_BB, codes: null };
  const prefs = loadLearnPrefs();
  const format = learnFormat(prefs);
  const openSizeBb = walkSizes(format).includes(prefs.openSizeBb) ? prefs.openSizeBb : DEFAULT_WALK_SIZE_BB;
  return { format, openSizeBb, codes: null };
}

/** The line a tab starts on: its remembered seat, or the chart named in the address. */
function presetActions(mode: PlayMode, source: PlaySource, chartId: string | undefined): PlayAction[] {
  if (mode === 'opening') {
    const seat = loadLearnPrefs().seat;
    return openingSeats(source.format).includes(seat) ? firstToActLine(source.format, seat) : [];
  }
  const library = source.vsRaise;
  if (mode !== 'raise' || !library) return [];
  const requested = chartId ? getVsRaiseChart(library, chartId) : undefined;
  // A chart that exists but is held opens on its spot, where the screen says it is held back.
  const held = chartId && !requested && source.held.has(chartId) ? lineForHeldChartId(source.format, chartId) : null;
  if (held) return held;
  const first = situationsWithCharts(library)[0];
  const pick = first ? settlePick(library, { situation: first }) : null;
  const chart = requested ?? (pick ? findVsRaiseChart(library, pick.situation, pick.hero, pick.villain) : undefined);
  return chart ? lineForChart(chart) : facingOpenLine(source.format, 'BB', 'BTN');
}

interface HandPlayScreenProps {
  mode?: PlayMode;
  /** The chart named in `#/learn/raise/<chart id>`. */
  chartId?: string;
}

/**
 * The three Learn tabs on one screen. Any situation walks a hand seat by seat; First to act
 * and Facing a raise start on a spot of the same walk. The line of the library lives in the
 * address, as `#/learn/library?t=6&s=2.5&a=f,f,r`.
 */
export function HandPlayScreen({ mode = 'library', chartId }: HandPlayScreenProps) {
  const label = spotMode(mode).label;
  usePageTitle(label);
  const [query, setQuery] = useState<ScreenQuery>(() => readQuery(mode));
  const loaded = useWalkSource(query.format, query.openSizeBb);
  useReportShownFormat(query.format);

  useEffect(() => {
    if (mode !== 'library') return;
    const base = routeHref('/learn', LIBRARY_PARAM);
    const onHashChange = () => {
      if (window.location.hash === base || window.location.hash.startsWith(`${base}?`)) setQuery(libraryQuery());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [mode]);

  if (loaded.status === 'loading') {
    return (
      <main className="page learn-page">
        <h1 className="learn-title">{label}</h1>
        <p role="status" className="learn-hint mt-3">
          Loading charts
        </p>
      </main>
    );
  }
  if (loaded.status === 'error') {
    return (
      <main className="page learn-page">
        <h1 className="learn-title">{label}</h1>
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
    <Play
      mode={mode}
      chartId={chartId}
      source={loaded.source}
      dataset={loaded.dataset}
      query={query}
      onQuery={setQuery}
    />
  );
}

interface PlayProps {
  mode: PlayMode;
  chartId: string | undefined;
  source: PlaySource;
  dataset: Parameters<typeof PlaceholderBanner>[0]['dataset'];
  query: ScreenQuery;
  onQuery: (query: ScreenQuery) => void;
}

function addressOf(mode: PlayMode, state: PlayState, lineText: string): { base: string; next: string } | null {
  if (mode === 'library') {
    const base = routeHref('/learn', LIBRARY_PARAM);
    return { base, next: `${base}?${lineText}` };
  }
  if (mode === 'raise' && state.node?.ref.kind === 'vs-raise') {
    return { base: routeHref('/learn', vsRaiseParam()), next: routeHref('/learn', vsRaiseParam(state.node.ref.chart.id)) };
  }
  return null;
}

const GROUPS: Record<string, string> = {
  open: 'First to act',
  raise: 'Facing a raise',
  '3bet': 'Facing a three-bet',
  '4bet': 'Facing a four-bet',
  '5bet': 'Facing an all-in after a four-bet',
};

function menuItems(list: readonly SpotShortcut[], actions: readonly PlayAction[]): SpotMenuItem[] {
  const current = codesOf(actions).join(',');
  return list.map((s) => ({
    id: s.id,
    label: s.label,
    group: GROUPS[s.id.split('-')[0]],
    current: codesOf(s.actions).join(',') === current,
  }));
}

function evCellsOf(state: PlayState): EvMap[] {
  return state.node ? chartEvCells(state.node.ref) : [];
}

function Play({ mode, chartId, source, dataset, query, onQuery }: PlayProps) {
  const { format, openSizeBb } = source;
  const [selectedHand, setSelectedHand] = useState<string | null>(FIRST_HAND);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [chartStyle, setChartStyle] = useStoredChartStyle();
  const [chartView, setChartView] = useChartView();

  const preset = useMemo(() => presetActions(mode, source, chartId), [mode, source, chartId]);
  const actions = useMemo(() => actionsFromCodes(query.codes ?? codesOf(preset)), [query.codes, preset]);
  const state = useMemo(() => playHand(source, actions), [source, actions]);
  const type = typeId ? handTypeById(typeId) : undefined;
  const isDimmed = useMemo(() => (type ? (hand: string) => !type.has(hand) : undefined), [type]);
  const node = state.node;

  const lineText = buildWalkQuery(format, openSizeBb, state.actions);
  const address = addressOf(mode, state, lineText);
  useLayoutEffect(() => {
    if (!address) return;
    const current = window.location.hash;
    const onRoute = current === address.base || current.startsWith(`${address.base}?`) || current.startsWith(`${address.base}/`);
    if (onRoute && current !== address.next) window.history.replaceState(window.history.state, '', address.next);
  }, [address?.base, address?.next]); // eslint-disable-line react-hooks/exhaustive-deps

  const openingSeat = node?.kind === 'open' && openingSeats(format).includes(node.seat as AnyOpeningSeat) ? (node.seat as AnyOpeningSeat) : null;
  useEffect(() => {
    if (mode !== 'opening' || !openingSeat) return;
    saveLearnPrefs({ seat: openingSeat, openSizeBb, ...(format === '9max' ? { format } : {}) });
  }, [mode, openingSeat, openSizeBb, format]);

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

  const take = useCallback(
    (stepIndex: number, action: PlayAction) => setLine({ actions: state.actions.slice(0, stepIndex).concat(action) }),
    [setLine, state.actions],
  );
  const stepBack = (id: string) => setLine({ actions: state.actions.slice(0, Number(id.replace('back-', ''))) });

  const evCells = useMemo(() => evCellsOf(state), [state]);
  const hasEv = chartHasEv(evCells);
  const evShown = hasEv && chartView === 'ev';
  const sizes = walkSizes(format);
  const sizesOff = useMemo(() => sizesWithoutChart(format, state.actions), [format, state.actions]);
  const strip = useMemo(() => libraryStrip(source, state), [source, state]);
  const shortcuts = useMemo(() => spotShortcuts(source), [source]);
  const tiles = useMemo<Tile[]>(() => {
    if (!node) return [];
    const stripNow = strip.find((i) => i.kind === 'step' && i.isNow);
    const unsolved = new Set(stripNow?.kind === 'step' ? stripNow.choices.filter((c) => c.disabled).map((c) => c.id) : []);
    return actionStats(node).map((stat, i) => {
      const option = node.options[i];
      return {
        id: option.action,
        name: option.name,
        size: option.size,
        kind: actionKind(option.action, option.label),
        pct: stat.pct,
        combos: stat.combos,
        evBb: stat.evBb,
        unsolved: unsolved.has(option.action),
      };
    });
  }, [node, strip]);

  const announcement = node
    ? `${seatSubject(node.seat)} to act. ${node.title}.`
    : `${state.end?.title ?? 'The hand is over'}. ${state.end?.detail ?? ''}`;
  const chooseSpot = (id: string) => {
    const found = shortcuts.find((s) => s.id === id);
    if (found) setLine({ actions: found.actions });
  };

  const setup = (
    <SetupChip
      summary={`Cash 100bb · ${format === '9max' ? 9 : 6} players · opens to ${openSizeBb}bb`}
      settings={
        <>
          <TableSizeSwitch
            name="walk-table-size"
            format={format}
            onChange={(next) => setLine({ format: next, actions: [] })}
            unavailable={mode === 'raise' ? ['9max'] : []}
            noteId="of-nine-note"
          />
          {mode === 'raise' && (
            <p id="of-nine-note" className="of-note">
              {NINE_IN_REVIEW}
            </p>
          )}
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
            <p className="of-note">Raises are to {openSizeBb}bb at this table size.</p>
          )}
        </>
      }
      spots={menuItems(shortcuts, state.actions)}
      onSpot={chooseSpot}
      end={
        <>
          <SpotTypeLinks base="/learn" current={mode} />
          <button type="button" className="of-btn focus-ring" onClick={() => setLine({ actions: [] })}>
            Start over
          </button>
        </>
      }
    />
  );

  return (
    <>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <OneLayout
        heading={spotMode(mode).label}
        setup={setup}
        strip={<LineStrip items={strip} onBack={stepBack} onChoose={(action) => take(state.steps.length, action as PlayAction)} />}
        chart={
          node ? (
            <NodeChart
              mode={mode}
              state={state}
              reviewNote={vsRaiseReviewNote(source.vsRaise, node.ref.chart.id)}
              format={format}
              openSizeBb={openSizeBb}
              hasEv={hasEv}
              evShown={evShown}
              evMax={chartEvMax(evCells)}
              chartStyle={chartStyle}
              onChartStyle={setChartStyle}
              view={chartView}
              onView={setChartView}
              selectedHand={selectedHand}
              onSelectHand={setSelectedHand}
              isDimmed={isDimmed}
            />
          ) : (
            <EndChart state={state} onStartOver={() => setLine({ actions: [] })} />
          )
        }
        side={
          <SidePanel label="This decision" wide>
            <Section title={node ? 'Actions' : 'The result'} name="Actions" area="actions">
              {node && tiles.length > 0 && (
                <>
                  <ActionTiles tiles={tiles} showFigures label={`Actions for ${seatSubject(node.seat)}`} onTake={(id) => take(state.steps.length, id as PlayAction)} />
                  <Bar share parts={[...tiles].reverse().map((t) => ({ key: t.id, pct: t.pct ?? 0, look: { kind: t.kind } }))} />
                </>
              )}
              <Facts state={state} />
            </Section>
            {node && <HandPicked node={node} hand={selectedHand} format={format} openSizeBb={openSizeBb} />}
            {node && <HandTypes chart={node.ref} kind={node.kind} selected={typeId} onSelect={setTypeId} />}
          </SidePanel>
        }
        notes={
          <>
            <PlaceholderBanner dataset={dataset} className="learn-notice" />
            <HandNotes state={state} vsRaise={source.vsRaise} />
          </>
        }
      />
    </>
  );
}

/** Pot, what it costs to call and the pot odds. */
function Facts({ state }: { state: PlayState }) {
  const figures = spotFigures(state);
  const toCall = state.toCall ?? 0;
  const facts = state.node
    ? [
        ['Pot', bb(state.pot)],
        ['To call', bb(toCall)],
        ['Pot odds', state.potOddsPct === null ? 'none' : `${Math.round(state.potOddsPct)}%`],
      ]
    : figures.stats.map((s) => [s.label.replace(/^./, (c) => c.toUpperCase()), s.value]);
  return (
    <dl className="of-facts" aria-label="The spot">
      {facts.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

interface NodeChartProps {
  mode: PlayMode;
  /** The In review note of a chart with the review mark; the shared note when absent. */
  reviewNote: string | undefined;
  state: PlayState;
  format: TableFormat;
  openSizeBb: number;
  hasEv: boolean;
  evShown: boolean;
  evMax: number;
  chartStyle: Parameters<typeof ViewSwitches>[0]['chartStyle'];
  onChartStyle: Parameters<typeof ViewSwitches>[0]['onChartStyle'];
  view: Parameters<typeof ViewSwitches>[0]['view'];
  onView: Parameters<typeof ViewSwitches>[0]['onView'];
  selectedHand: string | null;
  onSelectHand: (hand: string) => void;
  isDimmed?: (hand: string) => boolean;
}

function NodeChart(props: NodeChartProps) {
  const { mode, state, format, openSizeBb, hasEv, evShown, evMax, chartStyle, selectedHand, onSelectHand, isDimmed } = props;
  const node = state.node!;
  const { ref } = node;
  return (
    <ChartFrame
      title={node.title}
      inReview={ref.kind === 'vs-raise'}
      reviewNote={props.reviewNote}
      help={<p className="m-0">{CHART_HELP}</p>}
      switches={<ViewSwitches view={props.view} onView={props.onView} hasEv={hasEv} chartStyle={chartStyle} onChartStyle={props.onChartStyle} />}
      actions={
        <>
          {canDrillChart(ref) && <DrillLink chartId={ref.chart.id} />}
          <ChartReport
            buildReport={() => {
              const base = { format, openSizeBb, hand: selectedHand, url: window.location.href };
              if (mode === 'opening') return reportForOpening({ ...base, seatPhrase: seatPhrase(node.seat) });
              if (mode === 'raise') return reportForRaise({ ...base, title: node.title });
              return reportForAnySituation({ ...base, heading: node.title });
            }}
          />
        </>
      }
      legend={chartLegend(ref, evShown, chartStyle)}
    >
      <ChartGrid
        chartRef={ref}
        chartStyle={chartStyle}
        evShown={evShown}
        evMax={evMax}
        selectedHand={selectedHand}
        onSelectHand={onSelectHand}
        isDimmed={isDimmed}
      />
    </ChartFrame>
  );
}

/** A hand that ended or ran out of charts: the same frame, with the pot and the way on in the place of the grid. */
function EndChart({ state, onStartOver }: { state: PlayState; onStartOver: () => void }) {
  const end = state.end;
  const isFlop = end?.kind === 'flop';
  const matchup = exploreMatchup(state);
  const href = `${routeHref('/explore')}${matchup ? `?m=${matchup}` : ''}`;
  return (
    <ChartFrame title={end?.title ?? 'The hand is over'} help={<p className="m-0">Pick a different action on an earlier card, or start over, to see a chart.</p>}>
      <div className="of-flop" data-kind={end?.kind}>
        <p>{end?.detail}</p>
        {isFlop ? (
          <>
            <p>
              Pot <b className="font-num">{bb(state.pot)}</b>. {state.seats.filter((s) => !s.folded).map((s) => seatSubject(s.seat)).join(' and ')} see the flop.
            </p>
            <a className="focus-ring" href={href}>
              Open this line in Explore
            </a>
          </>
        ) : (
          <button type="button" className="of-btn focus-ring" onClick={onStartOver}>
            Start over
          </button>
        )}
      </div>
    </ChartFrame>
  );
}
