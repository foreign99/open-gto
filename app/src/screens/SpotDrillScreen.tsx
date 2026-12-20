import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChartReport } from '../components/ChartReport';
import { PlayingCard } from '../components/drill/PlayingCard';
import { ActionTiles, type Tile } from '../components/frame/ActionTiles';
import { CHART_HELP, ChartGrid, chartEvCells, chartLegend } from '../components/frame/ChartGrid';
import { ChartFrame, OneLayout } from '../components/frame/ChartFrame';
import { LineStrip } from '../components/frame/LineStrip';
import { SidePanel } from '../components/frame/PanelParts';
import { SetupChip } from '../components/frame/SetupChip';
import { ChartSeg, ViewSwitches } from '../components/frame/ViewSwitches';
import { ChartNotes } from '../components/learn/ChartNotes';
import { useStoredChartStyle } from '../components/preflop/useStoredChartStyle';
import { handDetailText, handWithKind, MINE_LINE, optionName, tagText, valueText, whyLine } from '../components/spotdrill/drillText';
import { MyAnswers } from '../components/spotdrill/MyAnswers';
import { useDrillChart } from '../components/spotdrill/useDrillChart';
import { assignSuits, makeRng, type CardFace } from '../lib/drill';
import { actionKind, chipKind } from '../lib/action-kind';
import { reportForOpening, reportForRaise } from '../lib/chart-report';
import { bb, closeHandNames, drillSpotFor, type DrillSpot, type SpotAction, type SpotHand } from '../lib/drill-spot';
import { chartEvMax, chartHasEv } from '../lib/ev-view';
import { useChartView } from '../lib/ev-view-store';
import type { StripItem } from '../lib/hand-line';
import {
  accuracyPct,
  dealPool,
  gradeSpotAnswer,
  LEARNED_STREAK,
  newSession,
  pickHand,
  recordVerdict,
  verdictTitle,
  type DealMode,
  type SpotSession,
  type Verdict,
} from '../lib/drill-spot-play';
import { isSpotLearned, markSpotLearned } from '../lib/drill-spot-store';
import { saveLearnPrefs, type LearnPrefs } from '../lib/learn-prefs';
import { seatPhrase } from '../lib/preflop';
import { seatSubject } from '../lib/vs-raise-labels';
import { routeHref, vsRaiseParam } from '../shell/routes';
import { useReportShownFormat } from '../shell/shown-format';
import { usePageTitle } from '../shell/usePageTitle';
import '../styles/frame.css';
import '../styles/learn.css';
import '../styles/vs-raise.css';

const TITLE = 'Drill one spot';

/** A different seed for each visit. Randomness lives here, never in the rules. */
function freshSeed(): number {
  return (Date.now() ^ Math.floor(performance.now() * 1000)) >>> 0;
}

function Message({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <main className="of-page">
      <h1 className="learn-title">{TITLE}</h1>
      <div className="learn-unavailable panel" role={children ? 'alert' : undefined}>
        <p className="learn-unavailable-title">{title}</p>
        <p className="learn-hint">{text}</p>
        {children}
      </div>
      <p>
        <a className="of-btn focus-ring" href={routeHref('/learn')}>
          Back to the charts
        </a>
      </p>
    </main>
  );
}

/**
 * The drill for one chart, opened at `#/practice/spot/<chart id>`. The chart comes from the
 * same data as the Learn screens, loaded here and not with the rest of the app.
 */
export function SpotDrillScreen({ chartId }: { chartId: string }) {
  usePageTitle(TITLE);
  const state = useDrillChart(chartId);
  if (state.status === 'loading') {
    return (
      <main className="of-page">
        <h1 className="learn-title">{TITLE}</h1>
        <p role="status" className="learn-hint">
          Loading the chart
        </p>
      </main>
    );
  }
  if (state.status === 'error') {
    return (
      <Message title="The chart did not load" text="Check your connection and try again.">
        <button type="button" onClick={state.retry} className="of-btn focus-ring">
          Try again
        </button>
      </Message>
    );
  }
  const spot = state.status === 'ready' ? drillSpotFor(state.ref, state.reviewNote) : null;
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

type ChartShown = 'mine' | 'solver';

const COVER_TEXT = 'Pick an action. The solver chart opens here after your answer.';

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The hand's line as the strip draws it: folds collapsed, the seat to act as a read-only card with its choices. */
function drillStrip(spot: DrillSpot): StripItem[] {
  const items: StripItem[] = [];
  let folds: string[] = [];
  const flush = () => {
    if (folds.length === 0) return;
    items.push({ kind: 'slim', id: `fold-${items.length}`, text: `${folds.join(', ')} ${folds.length > 1 ? 'fold' : 'folds'}` });
    folds = [];
  };
  const stackOf = (seat: string) => `${bb(spot.table.seats.find((s) => s.seat === seat)?.stack ?? 0)}`;
  spot.strip.forEach((step, index) => {
    if (step.tone === 'quiet') {
      folds.push(step.seat);
      return;
    }
    flush();
    const isNow = step.tone === 'you';
    items.push({
      kind: 'step',
      id: isNow ? 'now' : `step-${index}`,
      seat: step.seat,
      seatName: cap(seatSubject(step.seat)),
      stack: stackOf(step.seat),
      isNow,
      choices: isNow
        ? spot.options.map((option) => ({
            id: option.action,
            label: option.name,
            kind: actionKind(option.action, spot.kind === 'open' && option.action === 'raise' ? 'Raise to' : option.name),
          }))
        : [{ id: 'taken', label: cap(step.text), taken: true, kind: chipKind(step.text) ?? undefined }],
    });
  });
  flush();
  return items;
}

function reportFor(spot: DrillSpot, hand: string | null): string {
  const { chart } = spot.ref;
  const base = { format: spot.format, openSizeBb: chart.openSizeBb, hand, url: window.location.href };
  if (spot.ref.kind === 'open') return reportForOpening({ ...base, seatPhrase: seatPhrase(spot.ref.chart.heroSeat) });
  return reportForRaise({ ...base, title: spot.title });
}

function Drill({ spot }: { spot: DrillSpot }) {
  useReportShownFormat(spot.format);
  const rng = useRef(makeRng(freshSeed()));
  const learnedBefore = useMemo(() => isSpotLearned(spot.id), [spot.id]);
  const [session, setSession] = useState<SpotSession>(newSession);
  const [mode, setMode] = useState<DealMode>('all');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [shown, setShown] = useState<ChartShown>('solver');
  const [chartStyle, setChartStyle] = useStoredChartStyle();
  const [chartView, setChartView] = useChartView();
  const [selected, setSelected] = useState<string | null>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  const closeCount = useMemo(() => closeHandNames(spot).length, [spot]);
  const handCount = Object.keys(spot.hands).length;
  const strip = useMemo(() => drillStrip(spot), [spot]);
  const evCells = useMemo(() => chartEvCells(spot.ref), [spot.ref]);
  const hasEv = chartHasEv(evCells);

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
    setSelected(null);
    if (updated.learned) markSpotLearned(spot.id);
  };

  const nextHand = (dealMode: DealMode = shownMode, missed: readonly string[] = session.missed) => {
    setDeal(dealFrom(dealMode, missed, deal.hand.hand));
    setVerdict(null);
    setSelected(null);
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

  const solver = shown === 'solver';
  const evShown = solver && hasEv && chartView === 'ev';
  const covered = solver && !answered;
  const outlined = solver ? selected ?? (answered ? deal.hand.hand : null) : deal.hand.hand;

  const tiles = useMemo<Tile[]>(
    () =>
      spot.options.map((option) => {
        const pct = deal.hand.shares[option.action] ?? 0;
        const done = verdict !== null;
        const value = done && spot.hasEv ? valueText(option, deal.hand) : null;
        const tag = done ? tagText(option, verdict) : '';
        return {
          id: option.action,
          name: option.name,
          size: option.action === 'fold' ? undefined : option.size,
          kind: actionKind(option.action, spot.kind === 'open' && option.action === 'raise' ? 'Raise to' : option.name),
          shortcut: option.key,
          pct,
          sub: [tag, value].filter(Boolean).join(' · '),
          pctOf: 'of the time',
        };
      }),
    [spot, deal.hand, verdict],
  );

  const backHref = backTarget(spot);
  const backToChart = () => rememberChartForLearn(spot);
  const keys = spot.options.map((option) => `${option.key} for ${option.name.toLowerCase()}`).join(', ');

  const setup = (
    <SetupChip
      summary={spot.facts.join(' · ')}
      settingsLabel="This spot"
      settings={
        <p className="of-note m-0">
          This drill is for one chart. To change the table or the raise size,{' '}
          <a className="focus-ring" href={backHref} onClick={backToChart}>
            go back to the chart
          </a>
          .
        </p>
      }
      spots={[
        { id: 'chart', label: 'Back to the chart' },
        { id: 'practice', label: 'Practice' },
      ]}
      onSpot={(id) => {
        if (id === 'chart') {
          backToChart();
          window.location.hash = backHref;
        } else window.location.hash = routeHref('/practice');
      }}
    />
  );

  const chart = (
    <ChartFrame
      title={spot.title}
      inReview={spot.inReview}
      reviewNote={spot.reviewNote}
      help={<p className="m-0">{solver ? CHART_HELP : MINE_LINE}</p>}
      switches={
        <>
          <ChartSeg<ChartShown>
            legend="Chart shows"
            name="spot-chart-view"
            value={shown}
            choices={[
              { value: 'solver', label: 'Solver chart' },
              { value: 'mine', label: 'My answers' },
            ]}
            onChange={(next) => {
              setShown(next);
              setSelected(null);
            }}
          />
          {solver && <ViewSwitches view={chartView} onView={setChartView} hasEv={hasEv} chartStyle={chartStyle} onChartStyle={setChartStyle} />}
        </>
      }
      actions={
        <>
          <a className="of-btn focus-ring" href={backHref} onClick={backToChart}>
            Back to the chart
          </a>
          <ChartReport buildReport={() => reportFor(spot, outlined)} />
        </>
      }
      cover={covered ? <p className="of-cover-text">{COVER_TEXT}</p> : undefined}
      legend={
        solver ? (
          chartLegend(spot.ref, evShown, chartStyle)
        ) : (
          <p>
            {MINE_LINE} {Object.keys(session.marks).length} of {handCount} hands seen.
          </p>
        )
      }
    >
      <div inert={covered || undefined}>
        {solver ? (
          <ChartGrid
            chartRef={spot.ref}
            chartStyle={chartStyle}
            evShown={evShown}
            evMax={chartEvMax(evCells)}
            selectedHand={outlined}
            onSelectHand={setSelected}
          />
        ) : (
          <MyAnswers spot={spot} session={session} current={deal.hand.hand} />
        )}
      </div>
    </ChartFrame>
  );

  const side = (
    <SidePanel label="Your question">
      <div className="of-hero">
        <div className="of-hero-cards">
          <PlayingCard face={deal.faces[0]} />
          <PlayingCard face={deal.faces[1]} />
        </div>
        <div>
          <p className="of-question" aria-live="polite">
            What do you do with <b>{handWithKind(deal.hand.hand)}</b>?
          </p>
          <p className="of-note m-0 font-num">{spot.situationLine}</p>
        </div>
      </div>
      <ActionTiles
        tiles={tiles}
        showFigures={answered}
        label="Your answer"
        groupRef={groupRef}
        pickedId={verdict?.chosen ?? null}
        locked={answered}
        onTake={(id) => answer(id as SpotAction)}
      />
      <div className="of-feedback" role="status">
        {verdict ? (
          <>
            <p className="of-verdict-title" data-outcome={verdict.outcome}>
              {verdictTitle(verdict, (action) => optionName(spot, action))}
            </p>
            <p className="of-note m-0">{whyLine(spot, deal.hand, verdict)}</p>
            <button ref={nextRef} type="button" className="of-next focus-ring" onClick={() => nextHand()}>
              Next hand <span>(Space)</span>
            </button>
          </>
        ) : (
          <p className="of-note m-0">
            Keys {keys} work too. The solver split{spot.hasEv ? ' and the value of each action' : ''} appear after you answer.
          </p>
        )}
      </div>
      <ChartSeg<DealMode>
        legend="Deal me"
        name="spot-deal"
        value={shownMode}
        onChange={chooseMode}
        choices={[
          { value: 'all', label: `All hands ${handCount}` },
          { value: 'close', label: `Close decisions ${closeCount}` },
          { value: 'missed', label: `Missed ${session.missed.length}` },
        ]}
        isOff={(value) => (value === 'close' && closeCount === 0) || (value === 'missed' && session.missed.length === 0)}
      />
      <div className="of-score" role="group" aria-label="Score">
        <span>
          <b className="font-num">{session.streak}</b> in a row
        </span>
        <span>
          <b className="font-num">{accuracyPct(session)}%</b> of {session.count} {session.count === 1 ? 'hand' : 'hands'}
        </span>
        {learnedBefore && <span>Learned before</span>}
      </div>
      <p className="of-note m-0">{goalText}</p>
      <div
        className="of-bar-track of-share"
        role="progressbar"
        aria-label="Streak toward learned"
        aria-valuemin={0}
        aria-valuemax={LEARNED_STREAK}
        aria-valuenow={session.learned ? LEARNED_STREAK : progress}
      >
        <i className="of-bar-fill" style={{ flexBasis: `${session.learned ? 100 : (progress / LEARNED_STREAK) * 100}%`, backgroundColor: 'var(--brand-primary)' }} />
      </div>
      {solver && selected && (
        <p className="of-note m-0" aria-live="polite">
          {handDetailText(spot, selected)}
        </p>
      )}
      <div>
        <h3 className="of-sec-h">Missed this session</h3>
        {session.missed.length > 0 ? (
          <ul className="of-missed" aria-label="Missed this session">
            {session.missed.map((hand) => (
              <li key={hand} className="font-num">
                {hand}
              </li>
            ))}
          </ul>
        ) : (
          <p className="of-note m-0">Nothing missed yet.</p>
        )}
      </div>
      <button type="button" className="of-btn focus-ring" onClick={reset}>
        Start this spot again
      </button>
    </SidePanel>
  );

  return (
    <OneLayout
      heading={spot.title}
      setup={setup}
      strip={<LineStrip items={strip} label="Action so far" />}
      chart={chart}
      side={side}
      notes={spot.ref.kind === 'open' ? <ChartNotes chart={spot.ref.chart} /> : undefined}
    />
  );
}
