import { useEffect, useState } from 'react';
import { VsRaiseGrid } from '../components/vsraise/VsRaiseGrid';
import {
  RadioGroup,
  VsRaiseHandDetail,
  VsRaiseLegend,
  VsRaiseNotes,
  VsRaiseTotals,
} from '../components/vsraise/VsRaiseParts';
import { SpotTypeLinks } from '../components/vsraise/SpotTypeLinks';
import { useVsRaiseLibrary } from '../components/vsraise/useVsRaiseLibrary';
import { tableSizeWord } from '../components/table/TableSizeSwitch';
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
import { pickOf, SITUATION_CHOICE_LABEL, settlePick, type Pick3 } from '../lib/vs-raise-view';
import { routeHref, vsRaiseParam } from '../shell/routes';
import { useReportShownFormat } from '../shell/shown-format';
import { useMediaQuery } from '../shell/useMediaQuery';
import '../styles/learn.css';
import '../styles/vs-raise.css';

/** From this width the hand detail sits beside the chart, as on the opening charts. */
const PANEL_QUERY = '(min-width: 1281px)';

/** Puts the chart's id in the address without a history entry or a page change. */
function showChartInAddress(chartId: string): void {
  window.history.replaceState(window.history.state, '', routeHref('/learn', vsRaiseParam(chartId)));
}

function Loading() {
  return (
    <main className="page learn-page">
      <h1 className="learn-title">Charts after a raise</h1>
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
  const state = useVsRaiseLibrary();
  useReportShownFormat('6max');
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') {
    return (
      <main className="page learn-page">
        <h1 className="learn-title">Charts after a raise</h1>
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
  const hasPanel = useMediaQuery(PANEL_QUERY);

  // Back and forward, and links from the search palette, change the id in the address.
  useEffect(() => {
    if (!chartId) return;
    const target = getVsRaiseChart(library, chartId);
    if (target) setPick(pickOf(target));
    setIsHeld(target === undefined);
  }, [chartId, library]);

  const situations = situationsWithCharts(library);
  const chart = pick && !isHeld ? findVsRaiseChart(library, pick.situation, pick.hero, pick.villain) : undefined;

  const choose = (want: Partial<Pick3> & { situation: Pick3['situation'] }) => {
    const next = settlePick(library, want);
    if (!next) return;
    setPick(next);
    setIsHeld(false);
    const target = findVsRaiseChart(library, next.situation, next.hero, next.villain);
    if (target) showChartInAddress(target.id);
  };

  return (
    <main className="page learn-page">
      <div className="learn-layout">
        <section aria-label="Chart settings" className="learn-inspector panel">
          <h1 className="learn-title">Charts after a raise</h1>
          <p className="learn-lede">
            What to do when someone raised before you, or when you raised and got re-raised, in a{' '}
            {tableSizeWord(library.format)} cash game with 100 big blinds each. The first raise is to{' '}
            {library.openSizeBb} big blinds.
          </p>
          <div className="learn-section">
            <SpotTypeLinks base="/learn" current="raise" />
          </div>
          {pick && (
            <>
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
            </>
          )}
        </section>

        <section aria-label="Chart" className="learn-chart vr-chart">
          {chart ? (
            <>
              <div className="vr-head">
                <h2 className="vr-title">{vsRaiseTitle(chart)}</h2>
                <p className="vr-desc">{vsRaiseDescription(chart)}</p>
              </div>
              <div className="vr-totals-wrap">
                <VsRaiseTotals chart={chart} />
              </div>
              <div className="vr-grid-wrap">
                <VsRaiseGrid chart={chart} selectedHand={selectedHand} onSelectHand={(hand) => setSelectedHand(hand)} />
              </div>
              {!hasPanel && (
                <div className="vr-detail-wrap">
                  <VsRaiseHandDetail chart={chart} hand={selectedHand} />
                </div>
              )}
              <div className="vr-legend-wrap">
                <VsRaiseLegend chart={chart} />
              </div>
              <div className="vr-notes-wrap">
                <VsRaiseNotes notes={vsRaiseNotes(library, chart.id)} />
              </div>
            </>
          ) : (
            <div className="learn-unavailable panel">
              <p className="learn-unavailable-title">Not available yet</p>
              <p className="learn-hint">This chart is not ready. Choose another spot.</p>
            </div>
          )}
        </section>

        {hasPanel && chart && (
          <div className="learn-detail">
            <VsRaiseHandDetail chart={chart} hand={selectedHand} />
          </div>
        )}
      </div>
    </main>
  );
}
