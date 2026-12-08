import { useMemo, useRef, useState } from 'react';
import { DrillPlay, type Reveal } from '../components/drill/DrillPlay';
import { DrillSetup } from '../components/drill/DrillSetup';
import { DrillSummary } from '../components/drill/DrillSummary';
import {
  answer,
  buildReviewSession,
  buildSession,
  chartsFor,
  drillChartsFromDataset,
  gradeCard,
  isFinished,
  nextCard,
  sessionStatus,
  summarise,
  type OpenAnswer,
  type Session,
} from '../lib/drill';
import { canDrillOn } from '../lib/charts';
import {
  loadProgress,
  loadSetup,
  recordAnswer,
  resetProgress,
  saveSetup,
  storageAvailable,
  type DrillSetup as Setup,
} from '../lib/progress';
import '../styles/practise.css';
import { PlaceholderBanner } from '../shell/PlaceholderBanner';
import { useOpeningDataset } from '../shell/useOpeningDataset';

/** A different seed for each session. Randomness lives here, never in lib/drill.ts. */
function freshSeed(): number {
  return (Date.now() ^ Math.floor(performance.now() * 1000)) >>> 0;
}

/**
 * Practise: setup, then one card at a time, then a summary. Session state is the plain data
 * from lib/drill.ts; `reveal` holds the answer being shown until the player moves on.
 */
export function PractiseScreen() {
  const dataset = useOpeningDataset();
  const [setup, setSetup] = useState<Setup>(loadSetup);
  const [progress, setProgress] = useState(loadProgress);
  // The in-memory progress is the truth while the page is open; storage is a best-effort copy.
  const progressRef = useRef(progress);
  const [canSave, setCanSave] = useState(storageAvailable);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const allCharts = useMemo(() => (dataset ? drillChartsFromDataset(dataset) : []), [dataset]);

  const startSession = (next: Session) => {
    if (next.cards.length === 0) {
      setNotice('None of those hands are in the charts that are loaded, so there is nothing to practise.');
      return;
    }
    setNotice(null);
    setReveal(null);
    setSession(next);
  };
  const handleStart = () => {
    saveSetup(setup);
    startSession(buildSession(chartsFor(allCharts, setup.seat, setup.openSizeBb), freshSeed()));
  };
  const handleReview = () => startSession(buildReviewSession(progress.review, allCharts, freshSeed()));
  const handleReviewMissed = (session: Session) => {
    const missed = summarise(session).missed.map((m) => m.card);
    startSession(buildReviewSession(missed, allCharts, freshSeed()));
  };
  const handleChange = (next: Setup) => {
    setSetup(next);
    saveSetup(next);
  };

  const handleAnswer = (choice: OpenAnswer) => {
    if (!session || reveal) return;
    const card = nextCard(session);
    if (!card) return;
    const grade = gradeCard(card, choice);
    const firstAttempt = sessionStatus(session).retry === false;
    const result = recordAnswer(progressRef.current, {
      seat: card.seat,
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
        <p className="text-base">
          Practice is switched off in this build because the charts are placeholders. Drilling on
          them would teach wrong answers.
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
          onChangeSetup={() => setSession(null)}
        />
      );
    }
    return (
      <DrillPlay
        card={card}
        status={sessionStatus(session)}
        reveal={reveal}
        onAnswer={handleAnswer}
        onNext={() => setReveal(null)}
      />
    );
  };

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:px-6">
      <h1 className="text-2xl font-bold tracking-tight">Practise</h1>
      <PlaceholderBanner dataset={dataset} className="mt-4" />
      {!canSave && (
        <p role="status" className="mt-4 text-sm text-[var(--ink-muted)]">
          Progress will not be saved in this browser.
        </p>
      )}
      {notice && (
        <p role="status" className="mt-4 text-sm text-[var(--warn-ink)]">
          {notice}
        </p>
      )}
      <div className="mt-4">{body()}</div>
    </main>
  );
}
