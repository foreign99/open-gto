import { useEffect, useId, useState } from 'react';
import { ChartReport } from '../components/ChartReport';
import { DrillLink } from '../components/spotdrill/DrillLink';
import { reportForRaise } from '../lib/chart-report';
import { VsRaiseGrid } from '../components/vsraise/VsRaiseGrid';
import {
  RadioGroup,
  VsRaiseHandDetail,
  VsRaiseKey,
  VsRaiseLegendNotes,
  VsRaiseNotes,
} from '../components/vsraise/VsRaiseParts';
import { ChartHeader, PreflopShell } from '../components/preflop/PreflopShell';
import { ReviewNote } from '../components/vsraise/ReviewNote';
import { SeatsDisclosure } from '../components/vsraise/SeatsDisclosure';
import { ChartStyleLine, EvViewToggle } from '../components/preflop/EvViewToggle';
import { chartEvMax, chartHasEv } from '../lib/ev-view';
import { useChartView } from '../lib/ev-view-store';
import { useStoredChartStyle } from '../components/preflop/useStoredChartStyle';
import { useVsRaiseLibrary } from '../components/vsraise/useVsRaiseLibrary';
import { TableSizeSwitch, tableSizeWord } from '../components/table/TableSizeSwitch';
import { WalkTable } from '../components/walk/WalkTable';
import { useStoredFormat } from '../components/preflop/useStoredFormat';
import { getSeatInfo } from '../lib/preflop';
import {
  findVsRaiseChart,
  getVsRaiseChart,
  heroSeatsFor,
  situationsWithCharts,
  villainSeatsFor,
  vsRaiseNotes,
  type VsRaiseLibrary,
} from '../lib/vs-raise';
import { vsRaiseDescription, vsRaiseTitle } from '../lib/vs-raise-labels';
import { spotMode } from '../lib/spot-modes';
import { spotTableView, vsRaiseTableView } from '../lib/walk-view';
import { pickOf, SITUATION_CHOICE_LABEL, settlePick, type Pick3 } from '../lib/vs-raise-view';
import { routeHref, vsRaiseParam } from '../shell/routes';
import { useReportShownFormat } from '../shell/shown-format';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/learn.css';
import '../styles/vs-raise.css';

/** Puts the chart's id in the address without a history entry or a page change. */
function showChartInAddress(chartId: string): void {
  window.history.replaceState(window.history.state, '', routeHref('/learn', vsRaiseParam(chartId)));
}

function Loading() {
  return (
    <main className="page learn-page">
      <h1 className="learn-title">{spotMode('raise').label}</h1>
      <p role="status" className="learn-hint mt-3">
        Loading charts
      </p>
    </main>
  );
}

/**
 * The charts for a decision after someone has raised: you facing a raise, or you raised and got
 * re-raised. Opened at `#/learn/raise`, or `#/learn/raise/<chart id>` for one chart. The chart
 * data is loaded here, not with the rest of the app.
 */
export function VsRaiseLearnScreen({ chartId }: { chartId?: string }) {
  usePageTitle(spotMode('raise').label);
  const state = useVsRaiseLibrary();
  useReportShownFormat('6max');
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') {
    return (
      <main className="page learn-page">
        <h1 className="learn-title">{spotMode('raise').label}</h1>
        <div className="learn-unavailable panel mt-4" role="alert">
          <p className="learn-unavailable-title">The charts did not load</p>
          <p className="learn-hint">Check your connection and try again.</p>
          <button type="button" onClick={state.retry} className="practise-btn btn-quiet focus-ring mt-3 px-4">
            Try again
          </button>
        </div>
      </main>
    );
  }
  return <Loaded library={state.library} chartId={chartId} />;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const NINE_IN_REVIEW = 'Nine-player charts for this view are in review.';

/**
 * The table size switch. These charts exist for six players only, so nine stays on the switch
 * but cannot be chosen, with the reason where the raise size sits in the other views. A
 * nine-player choice made elsewhere is kept, not overwritten.
 */
function RaiseTableSize({ library }: { library: VsRaiseLibrary }) {
  const [, setStored] = useStoredFormat();
  const noteId = useId();
  return (
    <div className="pf-settings-row">
      <TableSizeSwitch
        name="vr-table-size"
        format={library.format}
        onChange={setStored}
        unavailable={['9max']}
        noteId={noteId}
      />
      <p id={noteId} className="pf-size-note">
        {NINE_IN_REVIEW}
      </p>
    </div>
  );
}

function Loaded({ library, chartId }: { library: VsRaiseLibrary; chartId?: string }) {
  const requested = chartId ? getVsRaiseChart(library, chartId) : undefined;
  const [pick, setPick] = useState<Pick3 | null>(() => {
    if (requested) return pickOf(requested);
    const first = situationsWithCharts(library)[0];
    return first ? settlePick(library, { situation: first }) : null;
  });
  // An id in the address that names no ready chart: nothing is drawn until a spot is chosen.
  const [isHeld, setIsHeld] = useState(chartId !== undefined && requested === undefined);
  const [selectedHand, setSelectedHand] = useState<string | null>(null);

  // Back and forward, and links from the search palette, change the id in the address.
  useEffect(() => {
    if (!chartId) return;
    const target = getVsRaiseChart(library, chartId);
    if (target) setPick(pickOf(target));
    setIsHeld(target === undefined);
  }, [chartId, library]);

  const situations = situationsWithCharts(library);
  const chart = pick && !isHeld ? findVsRaiseChart(library, pick.situation, pick.hero, pick.villain) : undefined;
  const [chartView, setChartView] = useChartView();
  const [chartStyle, setChartStyle] = useStoredChartStyle();
  const evCells = chart ? Object.values(chart.hands).map((cell) => cell.evBb) : [];
  const hasEv = chartHasEv(evCells);
  const evShown = hasEv && chartView === 'ev';
  const evMax = chartEvMax(evCells);

  const choose = (want: Partial<Pick3> & { situation: Pick3['situation'] }) => {
    const next = settlePick(library, want);
    if (!next) return;
    setPick(next);
    setIsHeld(false);
    const target = findVsRaiseChart(library, next.situation, next.hero, next.villain);
    if (target) showChartInAddress(target.id);
  };

  return (
    <PreflopShell
      current="raise"
      settings={<RaiseTableSize library={library} />}
      table={<WalkTable view={chart ? vsRaiseTableView(chart) : spotTableView(library.format, pick?.hero ?? null)} />}
      controls={
        pick && (
          <SeatsDisclosure current={`${pick.hero} vs ${pick.villain}`}>
            <div className="learn-section">
              <RadioGroup
                legend="Spot"
                name="vr-situation"
                options={situations}
                value={pick.situation}
                label={(situation) => SITUATION_CHOICE_LABEL[situation]}
                onSelect={(situation) => choose({ ...pick, situation })}
              />
            </div>
            <div className="learn-section">
              <RadioGroup
                legend="Your seat"
                name="vr-hero"
                options={heroSeatsFor(library, pick.situation)}
                value={pick.hero}
                label={(seat) => seat}
                accessibleName={(seat) => getSeatInfo(seat, library.format).label}
                onSelect={(hero) => choose({ ...pick, hero })}
              />
            </div>
            <div className="learn-section">
              <RadioGroup
                legend="Their seat"
                name="vr-villain"
                options={villainSeatsFor(library, pick.situation, pick.hero)}
                value={pick.villain}
                label={(seat) => seat}
                accessibleName={(seat) => getSeatInfo(seat, library.format).label}
                onSelect={(villain) => choose({ ...pick, villain })}
              />
            </div>
          </SeatsDisclosure>
        )
      }
      about={
        <p className="learn-lede">
          Includes spots where you raised and got re-raised. {capitalise(tableSizeWord(library.format))} cash
          game, 100 big blinds each, first raise to {library.openSizeBb} big blinds.
        </p>
      }
      header={
        chart ? (
          <ChartHeader
            heading={<h2 className="vr-title">{vsRaiseTitle(chart)}</h2>}
            summary={<p className="vr-desc">{vsRaiseDescription(chart)}</p>}
            legend={evShown ? null : <VsRaiseKey chart={chart} />}
            note={<ReviewNote />}
            view={
              <EvViewToggle
                view={chartView}
                onChange={setChartView}
                available={hasEv}
                chartStyle={chartStyle}
                onChartStyle={setChartStyle}
              />
            }
            line={<ChartStyleLine chartStyle={chartStyle} view={chartView} />}
            drill={<DrillLink chartId={chart.id} />}
            report={
              <ChartReport
                buildReport={() =>
                  reportForRaise({
                    format: library.format,
                    openSizeBb: library.openSizeBb,
                    title: vsRaiseTitle(chart),
                    hand: selectedHand,
                    url: window.location.href,
                  })
                }
              />
            }
          />
        ) : null
      }
      grid={
        chart ? (
          <VsRaiseGrid
            chart={chart}
            selectedHand={selectedHand}
            onSelectHand={(hand) => setSelectedHand(hand)}
            evView={evShown ? { max: evMax, decimals: 1 } : undefined}
            chartStyle={chartStyle}
          />
        ) : (
          <div className="learn-unavailable panel">
            <p className="learn-unavailable-title">Not available yet</p>
            <p className="learn-hint">This chart is not ready. Choose another spot.</p>
          </div>
        )
      }
      foot={chart ? <VsRaiseLegendNotes chart={chart} /> : null}
      detail={chart ? <VsRaiseHandDetail chart={chart} hand={selectedHand} /> : null}
      notes={chart ? <VsRaiseNotes notes={vsRaiseNotes(library, chart.id)} /> : null}
    />
  );
}
