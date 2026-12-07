import { useMemo, useState } from 'react';
import { DrillPlay, type Reveal } from '../components/drill/DrillPlay';
import { DrillSetup } from '../components/drill/DrillSetup';
import { DrillSummary } from '../components/drill/DrillSummary';
import {
  answer,
  buildReviewSession,
  buildSession,
  chartsFor,
  drillChartsFromDataset,
  gradeAnswer,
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
  const [session, setSession] = useState<Session | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const allCharts = useMemo(() => (dataset ? drillChartsFromDataset(dataset) : []), [dataset]);

  const startSession = (next: Session) => {
    if (next.cards.length === 0) return;
    setReveal(null);
    setSession(next);
  };
  const handleStart = () => {
    saveSetup(setup);
    startSession(buildSession(chartsFor(allCharts, setup.seat, setup.openSizeBb), freshSeed()));
  };
  const handleReview = () => startSession(buildReviewSession(progress.review, allCharts, freshSeed()));
  const handleChange = (next: Setup) => {
    setSetup(next);
    saveSetup(next);
  };

  const handleAnswer = (choice: OpenAnswer) => {
    if (!session || reveal) return;
    const card = nextCard(session);
    if (!card) return;
    const grade = gradeAnswer(card.raisePct, choice);
    const firstAttempt = sessionStatus(session).retry === false;
    setProgress(
      recordAnswer({
        seat: card.seat,
        openSizeBb: card.openSizeBb,
        hand: card.hand,
        raisePct: card.raisePct,
        answer: choice,
        grade,
        firstAttempt,
      }),
    );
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
          onReset={() => setProgress(resetProgress())}
        />
      );
    }
    const card = nextCard(session) ?? reveal?.card;
    if (!card || (isFinished(session) && reveal === null)) {
      return (
        <DrillSummary
          summary={summarise(session)}
          reviewCount={progress.review.length}
          onReview={handleReview}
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
      <div className="mt-4">{body()}</div>
    </main>
  );
}
