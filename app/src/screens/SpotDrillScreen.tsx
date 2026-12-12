import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChartNotes } from '../components/learn/ChartNotes';
import { SpotChartPanel, type ChartPanelView } from '../components/spotdrill/SpotChartPanel';
import { SpotQuestion } from '../components/spotdrill/SpotQuestion';
import { SpotSegments } from '../components/spotdrill/SpotSegments';
import { SpotTable } from '../components/spotdrill/SpotTable';
import { useDrillChart } from '../components/spotdrill/useDrillChart';
import { useStoredChartStyle } from '../components/preflop/useStoredChartStyle';
import { ReviewNote } from '../components/vsraise/ReviewNote';
import { assignSuits, makeRng, type CardFace } from '../lib/drill';
import { closeHandNames, drillSpotFor, type DrillSpot, type SpotAction, type SpotHand } from '../lib/drill-spot';
import {
  accuracyPct,
  dealPool,
  gradeSpotAnswer,
  LEARNED_STREAK,
  newSession,
  pickHand,
  recordVerdict,
  type DealMode,
  type SpotSession,
  type Verdict,
} from '../lib/drill-spot-play';
import { isSpotLearned, markSpotLearned } from '../lib/drill-spot-store';
import { saveLearnPrefs, type LearnPrefs } from '../lib/learn-prefs';
import { routeHref, vsRaiseParam } from '../shell/routes';
import { useReportShownFormat } from '../shell/shown-format';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/spot-drill.css';
import '../styles/vs-raise.css';
import '../styles/learn.css';

const TITLE = 'Drill one spot';

/** A different seed for each visit. Randomness lives here, never in the rules. */
function freshSeed(): number {
  return (Date.now() ^ Math.floor(performance.now() * 1000)) >>> 0;
}

function Message({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <main className="page sd-page">
      <h1 className="sd-title">{TITLE}</h1>
      <div className="learn-unavailable panel mt-4" role={children ? 'alert' : undefined}>
        <p className="learn-unavailable-title">{title}</p>
        <p className="learn-hint">{text}</p>
        {children}
      </div>
      <p className="sd-back-row">
        <a className="sd-link focus-ring" href={routeHref('/learn')}>
          Back to the charts
        </a>
      </p>
    </main>
  );
}

/**
 * The drill for one chart, opened at `#/practise/spot/<chart id>`. The chart comes from the
 * same data as the Learn screens, loaded here and not with the rest of the app.
 */
export function SpotDrillScreen({ chartId }: { chartId: string }) {
  usePageTitle(TITLE);
  const state = useDrillChart(chartId);
  if (state.status === 'loading') {
    return (
      <main className="page sd-page">
        <h1 className="sd-title">{TITLE}</h1>
        <p role="status" className="learn-hint mt-3">
          Loading the chart
        </p>
      </main>
    );
  }
  if (state.status === 'error') {
    return (
      <Message title="The chart did not load" text="Check your connection and try again.">
        <button type="button" onClick={state.retry} className="practise-btn btn-quiet focus-ring mt-3 px-4">
          Try again
        </button>
      </Message>
    );
  }
  const spot = state.status === 'ready' ? drillSpotFor(state.ref) : null;
  if (!spot) return <Message title="Not available yet" text="There is no drill for this chart. It may not be ready, or the address may be wrong." />;
  return <Drill spot={spot} />;
}

/** Where "Back to the chart" goes: the Learn screen showing this chart. */
function backTarget(spot: DrillSpot): string {
  if (spot.ref.kind === 'vs-raise') return routeHref('/learn', vsRaiseParam(spot.id));
  return routeHref('/learn');
}

/** Makes the Learn screen open on this chart: it reads its seat, size and table from the saved choice. */
function rememberChartForLearn(spot: DrillSpot): void {
  if (spot.ref.kind !== 'open') return;
  const { chart } = spot.ref;
  const prefs: LearnPrefs = { seat: chart.heroSeat as LearnPrefs['seat'], openSizeBb: chart.openSizeBb, ...(chart.format === '9max' ? { format: '9max' as const } : {}) };
  saveLearnPrefs(prefs);
}

interface Deal {
  hand: SpotHand;
  faces: readonly [CardFace, CardFace];
}

function Drill({ spot }: { spot: DrillSpot }) {
  useReportShownFormat(spot.format);
  const rng = useRef(makeRng(freshSeed()));
  const learnedBefore = useMemo(() => isSpotLearned(spot.id), [spot.id]);
  const [session, setSession] = useState<SpotSession>(newSession);
  const [mode, setMode] = useState<DealMode>('all');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [view, setView] = useState<ChartPanelView>('mine');
  const [chartStyle, setChartStyle] = useStoredChartStyle();
  const [selected, setSelected] = useState<string | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const closeCount = useMemo(() => closeHandNames(spot).length, [spot]);
  const handCount = Object.keys(spot.hands).length;

  const dealFrom = useCallback(
    (dealMode: DealMode, missed: readonly string[], previous: string | null): Deal => {
      const hand = pickHand(dealPool(spot, dealMode, new Set(missed)), previous, rng.current);
      return { hand, faces: assignSuits(hand.hand, rng.current) };
    },
    [spot],
  );
  const [deal, setDeal] = useState<Deal>(() => dealFrom('all', [], null));

  // A mode with nothing left to deal (no hand missed any more) falls back to the whole chart.
  const shownMode: DealMode = mode === 'missed' && session.missed.length === 0 ? 'all' : mode;

  const answer = (action: SpotAction) => {
    if (verdict) return;
    const next = gradeSpotAnswer(deal.hand, action);
    const updated = recordVerdict(session, deal.hand.hand, next);
    setVerdict(next);
    setSession(updated);
    if (updated.learned) markSpotLearned(spot.id);
  };

  const nextHand = (dealMode: DealMode = shownMode, missed: readonly string[] = session.missed) => {
    setDeal(dealFrom(dealMode, missed, deal.hand.hand));
    setVerdict(null);
  };

  const chooseMode = (next: DealMode) => {
    setMode(next);
    nextHand(next);
  };

  const reset = () => {
    setSession(newSession());
    setMode('all');
    setSelected(null);
    setDeal(dealFrom('all', [], null));
    setVerdict(null);
  };

  // After the answer, focus is on "Next hand"; after the next deal, it goes to the answer group
  // (not to a button, so a Space press cannot answer by accident).
  const answered = verdict !== null;
  const firstDeal = useRef(true);
  useEffect(() => {
    if (answered) {
      nextRef.current?.focus();
      return;
    }
    if (firstDeal.current) {
      firstDeal.current = false;
      return;
    }
    groupRef.current?.focus({ preventScroll: true });
  }, [answered, deal]);

  const stateRef = useRef({ answered, answer, nextHand, spot });
  stateRef.current = { answered, answer, nextHand, spot };
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      const current = stateRef.current;
      if (event.key === ' ' || event.key === 'Enter') {
        // Space goes on to the next hand, unless a control has the key for itself.
        if (!current.answered || target?.closest('button, a, input, select, textarea, [role="radio"]')) return;
        event.preventDefault();
        current.nextHand();
        return;
      }
      if (target?.closest('input, textarea, select')) return;
      const option = current.spot.options.find((candidate) => candidate.key.toLowerCase() === event.key.toLowerCase());
      if (option && !current.answered) current.answer(option.action);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const progress = Math.min(session.streak, LEARNED_STREAK);
  const goalText = session.learned
    ? 'Spot learned. Keep going, or try close decisions.'
    : `${LEARNED_STREAK} in a row marks this spot learned. ${progress} of ${LEARNED_STREAK}.`;

  return (
    <main className="page sd-page" data-seats={spot.table.seats.length}>
      <div className="sd-bar">
        <div className="sd-bar-main">
          <p className="sd-crumb">
            <a className="focus-ring" href={routeHref('/practise')}>
              Practise
            </a>{' '}
            / {TITLE}
          </p>
          <h1 className="sd-title">{spot.title}</h1>
          <ul className="sd-facts" aria-label="Settings of this spot">
            {spot.facts.map((fact) => (
              <li key={fact} className="font-num">
                {fact}
              </li>
            ))}
            {learnedBefore && <li className="sd-learned">Learned before</li>}
          </ul>
          {spot.inReview && <ReviewNote className="sd-review" />}
          <p className="sd-back-row">
            <a className="sd-link focus-ring" href={backTarget(spot)} onClick={() => rememberChartForLearn(spot)}>
              Back to the chart
            </a>
          </p>
        </div>
        <div className="sd-score" role="group" aria-label="Score">
          <div className="sd-stat">
            <b className="font-num">{session.streak}</b>
            <span>in a row</span>
          </div>
          <div className="sd-stat">
            <b className="font-num">{accuracyPct(session)}%</b>
            <span>{session.count} {session.count === 1 ? 'hand' : 'hands'}</span>
          </div>
          <div className="sd-stat sd-goal">
            <span>{goalText}</span>
            <div
              className="sd-goal-bar"
              role="progressbar"
              aria-label="Streak toward learned"
              aria-valuemin={0}
              aria-valuemax={LEARNED_STREAK}
              aria-valuenow={session.learned ? LEARNED_STREAK : progress}
            >
              <i style={{ width: `${session.learned ? 100 : (progress / LEARNED_STREAK) * 100}%` }} />
            </div>
          </div>
        </div>
      </div>

      <div className="sd-cols">
        <section className="panel sd-panel" aria-label="Table">
          <div className="sd-row">
            <ol className="sd-line" aria-label="Action so far">
              {spot.strip.map((step, index) => (
                <li key={`${step.seat}-${index}`} className="sd-step" data-tone={step.tone}>
                  <b>{step.seat}</b> {step.text}
                </li>
              ))}
            </ol>
            <SpotSegments<DealMode>
              legend="Deal me"
              name="spot-deal"
              value={shownMode}
              onChange={chooseMode}
              choices={[
                { value: 'all', label: <>All hands <small className="font-num">{handCount}</small></> },
                { value: 'close', label: <>Close decisions <small className="font-num">{closeCount}</small></>, disabled: closeCount === 0 },
                { value: 'missed', label: <>Missed <small className="font-num">{session.missed.length}</small></>, disabled: session.missed.length === 0 },
              ]}
            />
          </div>
          <SpotTable spot={spot} faces={deal.faces} />
          <SpotQuestion spot={spot} hand={deal.hand} verdict={verdict} onAnswer={answer} onNext={() => nextHand()} groupRef={groupRef} nextRef={nextRef} />
          {spot.ref.kind === 'open' && <ChartNotes chart={spot.ref.chart} />}
        </section>
        <SpotChartPanel
          spot={spot}
          session={session}
          current={deal.hand.hand}
          view={view}
          onView={setView}
          chartStyle={chartStyle}
          onChartStyle={setChartStyle}
          selected={selected}
          onSelect={setSelected}
          onReset={reset}
        />
      </div>
    </main>
  );
}
