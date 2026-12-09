import { DEFAULT_OPEN_SIZE_BB, type TableFormat } from '@schema/preflop.types';
import { useMemo, useRef, useState } from 'react';
import { DrillPlay, type Reveal } from '../components/drill/DrillPlay';
import { DrillSetup } from '../components/drill/DrillSetup';
import { DrillSummary } from '../components/drill/DrillSummary';
import { PractiseStats } from '../components/drill/PractiseStats';
import { TableSizeSwitch, tableSizeWord } from '../components/table/TableSizeSwitch';
import {
  answer,
  buildReviewSession,
  buildSession,
  chartsFor,
  drillChartsFromDataset,
  drillSeats,
  gradeCard,
  isFinished,
  nextCard,
  sessionStatus,
  summarise,
  type DrillChart,
  type OpenAnswer,
  type Session,
} from '../lib/drill';
import { canDrillOn, findOpenChart } from '../lib/charts';
import {
  loadProgress,
  loadSetup,
  recordAnswer,
  resetProgress,
  reviewForFormat,
  saveSetup,
  setupFormat,
  storageAvailable,
  type DrillSetup as Setup,
} from '../lib/progress';
import '../styles/practise.css';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { useReportShownFormat } from '../shell/shown-format';
import { useOpeningDataset } from '../shell/useOpeningDataset';

/** A different seed for each session. Randomness lives here, never in lib/drill.ts. */
function freshSeed(): number {
  return (Date.now() ^ Math.floor(performance.now() * 1000)) >>> 0;
}

/** The setup after a change of table size. A seat the new table lacks becomes "all seats". */
function withFormat(setup: Setup, format: TableFormat): Setup {
  const keepsSeat = setup.seat === 'all' || drillSeats(format).includes(setup.seat);
  const seat = keepsSeat ? setup.seat : 'all';
  const { openSizeBb } = setup;
  return format === '9max' ? { seat, openSizeBb, format } : { seat, openSizeBb };
}

/** The setup with a raise size these charts have, when the chosen one has no chart at all. */
function withUsableSize(setup: Setup, charts: readonly DrillChart[]): Setup {
  const sizes = charts.map((chart) => chart.openSizeBb);
  if (sizes.length === 0 || sizes.includes(setup.openSizeBb)) return setup;
  const openSizeBb = sizes.includes(DEFAULT_OPEN_SIZE_BB) ? DEFAULT_OPEN_SIZE_BB : sizes[0];
  return { ...setup, openSizeBb };
}

/**
 * Practise: setup, then one card at a time, then a summary. Session state is the plain data
 * from lib/drill.ts; `reveal` holds the answer being shown until the player moves on.
 */
export function PractiseScreen() {
  const [storedSetup, setSetup] = useState<Setup>(loadSetup);
  const format = setupFormat(storedSetup);
  const dataset = useOpeningDataset(format);
  useReportShownFormat(format);
  const [progress, setProgress] = useState(loadProgress);
  // The in-memory progress is the truth while the page is open; storage is a best-effort copy.
  const progressRef = useRef(progress);
  const [canSave, setCanSave] = useState(storageAvailable);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const allCharts = useMemo(() => (dataset ? drillChartsFromDataset(dataset) : []), [dataset]);
  const setup = withUsableSize(storedSetup, allCharts);

  const startSession = (next: Session) => {
    if (next.cards.length === 0) {
      setNotice('None of those hands are in the charts that are loaded, so there is nothing to practise.');
      return;
    }
    setNotice(null);
    setReveal(null);
    setSession(next);
    // The setup page is longer than a question, so start each session from the top.
    window.scrollTo({ top: 0 });
  };
  const handleStart = () => {
    saveSetup(setup);
    startSession(buildSession(chartsFor(allCharts, setup.seat, setup.openSizeBb), freshSeed()));
  };
  const handleReview = () =>
    startSession(buildReviewSession(reviewForFormat(progress, format), allCharts, freshSeed()));
  const handleReviewMissed = (session: Session) => {
    const missed = summarise(session).missed.map((m) => m.card);
    startSession(buildReviewSession(missed, allCharts, freshSeed()));
  };
  const handleChange = (next: Setup) => {
    setSetup(next);
    saveSetup(next);
  };

  const leaveSession = () => {
    setReveal(null);
    setSession(null);
  };

  const handleAnswer = (choice: OpenAnswer) => {
    if (!session || reveal) return;
    const card = nextCard(session);
    if (!card) return;
    const grade = gradeCard(card, choice);
    const firstAttempt = sessionStatus(session).retry === false;
    const result = recordAnswer(progressRef.current, {
      seat: card.seat,
      format: card.format,
      openSizeBb: card.openSizeBb,
      hand: card.hand,
      raisePct: card.raisePct,
      answer: choice,
      grade,
      firstAttempt,
    });
    progressRef.current = result.progress;
    setProgress(result.progress);
    if (!result.saved) setCanSave(false);
    setSession(answer(session, card.id, choice));
    setReveal({ card, answer: choice, grade });
  };

  const body = () => {
    if (dataset === null) return <p className="text-base text-[var(--ink-muted)]">Loading charts.</p>;
    if (!canDrillOn(dataset)) {
      return (
        <p className="max-w-2xl text-base">
          Drills on {tableSizeWord(format)} tables are switched off in this build because those
          charts are placeholders. Drilling on them would teach wrong answers.
        </p>
      );
    }
    if (session === null) {
      return (
        <DrillSetup
          charts={allCharts}
          setup={setup}
          progress={progress}
          onChange={handleChange}
          onStart={handleStart}
          onStartReview={handleReview}
          onReset={() => {
            progressRef.current = resetProgress();
            setProgress(progressRef.current);
          }}
        />
      );
    }
    const card = nextCard(session) ?? reveal?.card;
    if (!card || (isFinished(session) && reveal === null)) {
      return (
        <DrillSummary
          summary={summarise(session)}
          reviewCount={summarise(session).missed.length}
          onReview={() => handleReviewMissed(session)}
          onNewSession={handleStart}
          onChangeSetup={leaveSession}
        />
      );
    }
    return (
      <DrillPlay
        card={card}
        status={sessionStatus(session)}
        attempts={session.attempts}
        reveal={reveal}
        handsFor={(shown) => (dataset ? (findOpenChart(dataset, shown.seat, shown.openSizeBb)?.hands ?? null) : null)}
        onAnswer={handleAnswer}
        onNext={() => setReveal(null)}
        onLeave={leaveSession}
        notice={<PlaceholderBanner dataset={dataset} className="practise-notice" />}
      />
    );
  };

  const isPlaying = session !== null && !(isFinished(session) && reveal === null);

  return (
    <main className="page practise-page" data-view={isPlaying ? 'play' : 'page'}>
      {/* During a session the table is the page: the title stays for screen readers only. */}
      <div className={isPlaying ? 'sr-only' : 'practise-head'}>
        <h1 className={isPlaying ? undefined : 'practise-title display'}>Practise</h1>
        {session === null && (
          // Outside body() so the switch, and keyboard focus on it, survives while charts load.
          <div className="practise-head-tools">
            <TableSizeSwitch
              name="practise-table-size"
              format={format}
              onChange={(next) => handleChange(withFormat(storedSetup, next))}
            />
            <PractiseStats progress={progress} format={format} />
          </div>
        )}
      </div>
      {!isPlaying && <PlaceholderBanner dataset={dataset} className="practise-notice-top" />}
      {!canSave && (
        <p role="status" className="practise-status">
          Progress will not be saved in this browser.
        </p>
      )}
      {notice && (
        <p role="status" className="practise-status practise-status-warn">
          {notice}
        </p>
      )}
      <div className="practise-body">{body()}</div>
    </main>
  );
}
