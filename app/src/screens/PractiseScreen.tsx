import { DEFAULT_OPEN_SIZE_BB, type TableFormat } from '@schema/preflop.types';
import { useEffect, useMemo, useRef, useState } from 'react';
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
  type Grade,
  type OpenAnswer,
  type ReviewTarget,
  type Session,
} from '../lib/drill';
import { canDrillOn, findOpenChart } from '../lib/charts';
import { DRILL_DEPENDS, rememberReturn, type EntryTarget } from '../lib/basics-entry';
import { ladderIds } from '../lib/basics';
import { loadBasicsProgress, updateBasicsProgress, withOfferDismissed } from '../lib/basics-progress';
import { canShowStruggleOffer, missesInWindow } from '../lib/basics-offer';
import {
  clearDrillPause,
  loadDrillPause,
  pauseOf,
  rebuildSession,
  saveDrillPause,
  type DrillOrigin,
  type DrillPause,
} from '../lib/drill-pause';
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

function toTargets(hands: readonly ReviewTarget[], format: TableFormat): ReviewTarget[] {
  return hands.map((hand) => ({ seat: hand.seat, format: hand.format ?? format, openSizeBb: hand.openSizeBb, hand: hand.hand }));
}

function firstAttemptGrades(session: Session): Grade[] {
  return session.attempts.filter((attempt) => attempt.attemptNo === 1).map((attempt) => attempt.grade);
}

/** What the lesson's back link says: "your drill, hand 7 of 20" is the hand the player returns to. */
function returnLabel(session: Session | null): string {
  if (!session) return 'Practise';
  if (isFinished(session)) return 'your results';
  const status = sessionStatus(session);
  if (status.retry) return `your drill, ${status.done} of ${status.total} done`;
  return `your drill, hand ${Math.min(status.done + 1, status.total)} of ${status.total}`;
}

/** The struggle offer on show: the number of answers when it came up, and the misses it counts. */
interface OfferOnShow {
  at: number;
  misses: number;
}

/**
 * Practise: setup, then one card at a time, then a summary. Session state is the plain data
 * from lib/drill.ts; `reveal` holds the answer being shown until the player moves on.
 */
export function PractiseScreen() {
  // A drill set aside for a lesson is read once, when the screen opens.
  const [pause] = useState<DrillPause | null>(loadDrillPause);
  const [resuming, setResuming] = useState(pause !== null);
  const [storedSetup, setSetup] = useState<Setup>(() => pause?.setup ?? loadSetup());
  const format = setupFormat(storedSetup);
  const dataset = useOpeningDataset(format);
  useReportShownFormat(format);
  const [progress, setProgress] = useState(loadProgress);
  // The in-memory progress is the truth while the page is open; storage is a best-effort copy.
  const progressRef = useRef(progress);
  const [canSave, setCanSave] = useState(storageAvailable);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [origin, setOrigin] = useState<DrillOrigin | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [offerShown, setOfferShown] = useState(false);
  const [offer, setOffer] = useState<OfferOnShow | null>(null);
  const allCharts = useMemo(() => (dataset ? drillChartsFromDataset(dataset) : []), [dataset]);
  const setup = withUsableSize(storedSetup, allCharts);

  // Back from a lesson: rebuild the paused drill once the charts are loaded.
  useEffect(() => {
    if (!resuming || dataset === null) return;
    clearDrillPause();
    const resumed = pause && canDrillOn(dataset) ? rebuildSession(pause, allCharts) : null;
    if (pause && resumed) {
      setSession(resumed);
      setOrigin(pause);
      setOfferShown(pause.offerShown);
    }
    setResuming(false);
  }, [resuming, dataset, allCharts, pause]);

  const startSession = (next: Session, from: DrillOrigin) => {
    if (next.cards.length === 0) {
      setNotice('None of those hands are in the charts that are loaded, so there is nothing to practise.');
      return;
    }
    setNotice(null);
    setReveal(null);
    setOfferShown(false);
    setOffer(null);
    setOrigin(from);
    setSession(next);
    // The setup page is longer than a question, so start each session from the top.
    window.scrollTo({ top: 0 });
  };
  const handleStart = () => {
    saveSetup(setup);
    const seed = freshSeed();
    startSession(buildSession(chartsFor(allCharts, setup.seat, setup.openSizeBb), seed), { kind: 'normal', setup, seed });
  };
  const startReview = (hands: readonly ReviewTarget[]) => {
    const seed = freshSeed();
    const targets = toTargets(hands, format);
    startSession(buildReviewSession(targets, allCharts, seed), { kind: 'review', setup, seed, targets });
  };
  const handleReview = () => startReview(reviewForFormat(progress, format));
  const handleReviewMissed = (finished: Session) => startReview(summarise(finished).missed.map((m) => m.card));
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
    const next = answer(session, card.id, choice);
    setSession(next);
    setReveal({ card, answer: choice, grade });
    if (firstAttempt) considerOffer(next);
  };

  // At most once per drill session: showing it uses it up, whether or not it is taken.
  const considerOffer = (next: Session) => {
    const firstAttempts = firstAttemptGrades(next);
    const ready = canShowStruggleOffer({
      progress: loadBasicsProgress(),
      ladder: ladderIds(),
      dependsOn: DRILL_DEPENDS,
      offerShown,
      firstAttempts,
      now: Date.now(),
    });
    if (!ready) return;
    setOfferShown(true);
    setOffer({ at: next.attempts.length, misses: missesInWindow(firstAttempts) });
  };

  const handleDismissOffer = () => {
    updateBasicsProgress((current) => withOfferDismissed(current));
    setOffer(null);
  };

  // A lesson link was followed: set the drill aside and leave a ticket that leads back here.
  const handleOpenBasics = (target: EntryTarget) => {
    if (session && origin) saveDrillPause(pauseOf(origin, session, offerShown));
    rememberReturn(target, '/practise', returnLabel(session));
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
    if (resuming) return <p className="text-base text-[var(--ink-muted)]">Loading charts.</p>;
    if (session === null) {
      return (
        <DrillSetup
          charts={allCharts}
          setup={setup}
          progress={progress}
          onChange={handleChange}
          onStart={handleStart}
          onStartReview={handleReview}
          onOpenBasics={handleOpenBasics}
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
          onOpenBasics={handleOpenBasics}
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
        offerMisses={reveal && offer?.at === session.attempts.length ? offer.misses : null}
        onOpenBasics={handleOpenBasics}
        onDismissOffer={handleDismissOffer}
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
