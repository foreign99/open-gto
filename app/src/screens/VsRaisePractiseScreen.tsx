import type { Seat } from '@schema/preflop.types';
import type { VsRaiseAction, VsRaiseSituation } from '@schema/vs-raise.types';
import { Play as PlayIcon } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { GradeBadge, GradeKey } from '../components/drill/GradeKey';
import { GRADE_LABEL } from '../components/drill/grade-text';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from '../components/drill/buttons';
import { cardName, HandCards } from '../components/drill/PlayingCard';
import { SessionHud } from '../components/drill/SessionHud';
import { RadioGroup } from '../components/vsraise/VsRaiseParts';
import { PractiseHeadTools } from '../components/drill/PractiseHeadTools';
import { TableSizeSwitch } from '../components/table/TableSizeSwitch';
import { usePageTitle } from '../shell/usePageTitle';
import { useVsRaiseLibrary } from '../components/vsraise/useVsRaiseLibrary';
import { SESSION_SIZE } from '../lib/drill';
import { getSeatInfo } from '../lib/preflop';
import {
  getVsRaiseChart,
  heroSeatsFor,
  situationsWithCharts,
  type VsRaiseLibrary,
} from '../lib/vs-raise';
import {
  answerVsRaise,
  buildVsRaiseSession,
  currentQuestion,
  summariseVsRaise,
  type VsRaiseQuestion,
  type VsRaiseResult,
  type VsRaiseSession,
} from '../lib/vs-raise-drill';
import { ReviewNote } from '../components/vsraise/ReviewNote';
import { bigBlinds, formatShare, vsRaiseCloseText } from '../lib/vs-raise-labels';
import {
  ANSWER_KEY,
  actionForKey,
  chartsForSetup,
  SITUATION_CHOICE_LABEL,
  settleSetup,
  shortActionName,
  villainOptions,
  type PracticeSetup,
} from '../lib/vs-raise-view';
import { useReportShownFormat } from '../shell/shown-format';
import '../styles/practise.css';
import '../styles/vs-raise.css';

/** A different seed for each session. Randomness lives here, never in the lib. */
function freshSeed(): number {
  return (Date.now() ^ Math.floor(performance.now() * 1000)) >>> 0;
}

/** What was just answered, shown until the player moves on. */
interface Reveal {
  question: VsRaiseQuestion;
  action: VsRaiseAction;
  result: VsRaiseResult;
}

function optionLabel(question: Pick<VsRaiseQuestion, 'options'>, action: VsRaiseAction): string {
  return question.options.find((option) => option.action === action)?.label ?? action;
}

const INTERACTIVE = 'a, button, input, select, textarea, summary, [role="button"]';

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

/**
 * F, C, R and A answer (when the chart offers the action); Space and Enter go on after an
 * answer. Same rules as the opening drill: not in a text field, not with a modifier key, not
 * while a dialog is open, and a key on a focused button is left to the browser.
 */
function useAnswerKeys(
  container: RefObject<HTMLElement | null>,
  question: VsRaiseQuestion | null,
  reveal: Reveal | null,
  onAnswer: (action: VsRaiseAction) => void,
  onNext: () => void,
) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const inside = container.current?.contains(event.target as Node) ?? false;
      if (event.repeat && inside && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        return;
      }
      if (event.isComposing) return;
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat) return;
      const target = event.target;
      if (isTextField(target)) return;
      const outsideControl = target instanceof Element && !inside && target.closest(INTERACTIVE);
      if (outsideControl) return;
      if (!reveal && question) {
        const action = actionForKey(event.key, question.options.map((option) => option.action));
        if (action) {
          event.preventDefault();
          onAnswer(action);
        }
      } else if (reveal && (event.key === 'Enter' || event.key === ' ')) {
        if (target instanceof Element && target.closest(INTERACTIVE)) return;
        event.preventDefault();
        onNext();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [container, question, reveal, onAnswer, onNext]);
}

/**
 * Practice for the charts after a raise, at `#/practice/raise` (or `#/practice/raise/<chart id>`
 * for one chart). The chart data is loaded here, not with the rest of the app.
 */
export function VsRaisePractiseScreen({ chartId }: { chartId?: string }) {
  usePageTitle('Practice facing a raise');
  const state = useVsRaiseLibrary();
  useReportShownFormat('6max');
  if (state.status === 'loading') {
    return (
      <main className="page practise-page" data-view="page">
        <h1 className="practise-title display">Practice</h1>
        <p role="status" className="mt-4 text-base text-[var(--ink-muted)]">
          Loading charts
        </p>
      </main>
    );
  }
  if (state.status === 'error') {
    return (
      <main className="page practise-page" data-view="page">
        <h1 className="practise-title display">Practice</h1>
        <div role="alert" className="practise-card panel mt-4">
          <p className="practise-card-title">The charts did not load</p>
          <p className="practise-card-lede text-[var(--ink-muted)]">Check your connection and try again.</p>
          <button type="button" onClick={state.retry} className={`${SECONDARY_BUTTON} mt-3 px-4`}>
            Try again
          </button>
        </div>
      </main>
    );
  }
  return <Loaded library={state.library} chartId={chartId} />;
}

function initialSetup(library: VsRaiseLibrary, chartId: string | undefined): PracticeSetup {
  const chart = chartId ? getVsRaiseChart(library, chartId) : undefined;
  if (chart) return { situation: chart.situation, hero: chart.heroSeat, villain: chart.villainSeat };
  return { situation: situationsWithCharts(library)[0] ?? 'facing-open', hero: 'all', villain: 'all' };
}

function Loaded({ library, chartId }: { library: VsRaiseLibrary; chartId?: string }) {
  const [setup, setSetup] = useState<PracticeSetup>(() => initialSetup(library, chartId));
  const [session, setSession] = useState<VsRaiseSession | null>(null);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const isHeld = chartId !== undefined && getVsRaiseChart(library, chartId) === undefined;

  const start = () => {
    const charts = chartsForSetup(library, setup);
    const next = buildVsRaiseSession(charts, freshSeed(), SESSION_SIZE);
    if (next.questions.length === 0) {
      setNotice('There are no hands to practice for this spot.');
      return;
    }
    setNotice(null);
    setReveal(null);
    setSession(next);
    window.scrollTo({ top: 0 });
  };

  const leave = () => {
    setReveal(null);
    setSession(null);
  };

  const question = session ? currentQuestion(session) : null;
  const isPlaying = session !== null && (question !== null || reveal !== null);

  const handleAnswer = (action: VsRaiseAction) => {
    if (!session || reveal || !question) return;
    const next = answerVsRaise(session, question.id, action);
    const attempt = next.attempts[next.attempts.length - 1];
    if (!attempt) return;
    setSession(next);
    setReveal({ question, action, result: attempt.result });
  };

  return (
    <main className="page practise-page" data-view={isPlaying ? 'play' : 'page'}>
      <div className={isPlaying ? 'sr-only' : 'practise-head'}>
        <h1 className={isPlaying ? undefined : 'practise-title display'}>Practice</h1>
        {!session && (
          <PractiseHeadTools
            current="raise"
          />
        )}
      </div>
      {isHeld && !session && (
        <p role="status" className="practise-status practise-status-warn">
          That chart is not available yet. Choose another spot.
        </p>
      )}
      {notice && (
        <p role="status" className="practise-status practise-status-warn">
          {notice}
        </p>
      )}
      <div className="practise-body">
        {!session && <Setup library={library} setup={setup} onChange={(next) => setSetup(settleSetup(library, next))} onStart={start} />}
        {session && isPlaying && (
          <Play
            session={session}
            question={reveal?.question ?? question}
            reveal={reveal}
            onAnswer={handleAnswer}
            onNext={() => setReveal(null)}
            onLeave={leave}
          />
        )}
        {session && !isPlaying && <Summary session={session} onAgain={start} onChange={leave} />}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------
// Set-up
// ---------------------------------------------------------------------------

interface SetupProps {
  library: VsRaiseLibrary;
  setup: PracticeSetup;
  onChange: (setup: PracticeSetup) => void;
  onStart: () => void;
}

type SeatChoice = Seat | 'all';

/** The sentence that says why nine players is greyed on the table size switch. */
const SIZE_NOTE_ID = 'vr-practise-size-note';

function Setup({ library, setup, onChange, onStart }: SetupProps) {
  const heroes = heroSeatsFor(library, setup.situation);
  const villains = villainOptions(library, setup.situation, setup.hero);
  const seatLabel = (seat: SeatChoice) => (seat === 'all' ? 'All' : seat);
  const seatName = (seat: SeatChoice) => (seat === 'all' ? 'All seats' : getSeatInfo(seat, library.format).label);
  const count = chartsForSetup(library, setup).length;
  return (
    <div className="practise-setup">
      <section className="practise-setup-controls panel" aria-labelledby="vr-setup-title">
        <h2 id="vr-setup-title" className="practise-setup-title display">
          Set up a session
        </h2>
        <p className="practise-setup-lede">
          Someone raised before you, or you raised and got re-raised. Choose what to do, then see how often the solve plays
          each action with that hand. The first raise is to {library.openSizeBb} big blinds.{' '}
          <span id={SIZE_NOTE_ID}>Nine-player charts for this view are in review.</span>
        </p>
        <ReviewNote className="practise-review-note" />
        <div className="practise-fields">
          <TableSizeSwitch
            name="practise-table-size"
            format={library.format}
            onChange={() => undefined}
            unavailable={['9max']}
            noteId={SIZE_NOTE_ID}
          />
          <RadioGroup<VsRaiseSituation>
            legend="Spot"
            name="vr-practise-situation"
            options={situationsWithCharts(library)}
            value={setup.situation}
            label={(situation) => SITUATION_CHOICE_LABEL[situation]}
            onSelect={(situation) => onChange({ situation, hero: setup.hero, villain: setup.villain })}
          />
          <RadioGroup<SeatChoice>
            legend="Your seat"
            name="vr-practise-hero"
            options={['all', ...heroes]}
            value={setup.hero}
            label={seatLabel}
            accessibleName={seatName}
            onSelect={(hero) => onChange({ ...setup, hero })}
          />
          <RadioGroup<SeatChoice>
            legend="Their seat"
            name="vr-practise-villain"
            options={['all', ...villains]}
            value={setup.villain}
            label={seatLabel}
            accessibleName={seatName}
            onSelect={(villain) => onChange({ ...setup, villain })}
          />
        </div>
        <button type="button" disabled={count === 0} onClick={onStart} className={`${PRIMARY_BUTTON} practise-start`}>
          <PlayIcon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          Start a {SESSION_SIZE} hand session
        </button>
        <p className="practise-start-note">{SESSION_SIZE} hands per session.</p>
      </section>
      <div className="practise-setup-side">
        <section aria-labelledby="vr-practise-grades" className="practise-card panel">
          <h2 id="vr-practise-grades" className="practise-card-title">
            How answers are graded
          </h2>
          <div className="mt-3">
            <GradeKey glossSolver={false} />
          </div>
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// A hand in play
// ---------------------------------------------------------------------------

interface PlayProps {
  session: VsRaiseSession;
  question: VsRaiseQuestion | null;
  reveal: Reveal | null;
  onAnswer: (action: VsRaiseAction) => void;
  onNext: () => void;
  onLeave: () => void;
}

function Play({ session, question, reveal, onAnswer, onNext, onLeave }: PlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const firstRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const shown = question;
  useAnswerKeys(containerRef, reveal ? null : shown, reveal, onAnswer, onNext);

  const shownId = shown ? (reveal ? `${shown.id}:answered` : `${shown.id}:${session.attempts.length}`) : 'none';
  useEffect(() => {
    (reveal ? nextRef : firstRef).current?.focus({ preventScroll: true });
  }, [shownId, reveal]);

  if (!shown) return null;
  const firstAttempts = session.attempts.filter((attempt) => attempt.attemptNo === 1).length;
  const total = session.questions.length;
  const head = session.queue[0];
  const isSecondLook = !reveal && head?.attemptNo === 2;
  const position = Math.min(Math.max(firstAttempts + (reveal ? 0 : 1), 1), total);
  const label = isSecondLook ? `Second look at a missed hand (${firstAttempts} of ${total} done)` : `${position} of ${total}`;
  const hudAttempts = session.attempts.map((attempt) => ({ attemptNo: attempt.attemptNo, grade: attempt.result.grade }));
  const announcement = reveal
    ? `${reveal.result.correct ? 'Right' : 'Wrong'}. ${reveal.result.sharesText}`
    : `${cardName(shown.faces[0])} and ${cardName(shown.faces[1])}. ${shown.prompt}`;

  return (
    <div ref={containerRef} className="practise-play vr-play" data-answered={reveal !== null}>
      <SessionHud
        label={label}
        isCount={!isSecondLook}
        status={{ done: firstAttempts, total, retry: isSecondLook }}
        attempts={hudAttempts}
        isAsking={!reveal && !isSecondLook}
        onLeave={onLeave}
      />
      <div className="vr-hand">
        <HandCards key={shown.id} faces={shown.faces} />
      </div>
      <div className="vr-prompt">
        <p className="eyebrow">
          Pot {bigBlinds(shown.potBb)}. To call {bigBlinds(shown.toCallBb)}.
        </p>
        <h2 className="vr-question">{shown.prompt}</h2>
      </div>
      <div className="vr-answers" style={{ '--n': shown.options.length } as CSSProperties}>
        {shown.options.map((option, index) => {
          const share = shown.shares[option.action] ?? 0;
          return (
            <button
              key={option.action}
              ref={index === 0 ? firstRef : undefined}
              type="button"
              data-kind={option.action}
              data-chosen={reveal ? reveal.action === option.action : undefined}
              aria-keyshortcuts={ANSWER_KEY[option.action]}
              disabled={reveal !== null}
              onClick={() => onAnswer(option.action)}
              className="vr-answer"
            >
              <span className="vr-answer-label">{option.label}</span>
              {reveal ? (
                <>
                  <span className="vr-answer-pct font-num" aria-hidden="true">
                    {formatShare(share)}
                  </span>
                  <i className="vr-answer-fill" style={{ '--share': `${share}%` } as CSSProperties} aria-hidden="true" />
                </>
              ) : (
                <kbd className="keycap" aria-hidden="true">
                  {ANSWER_KEY[option.action]}
                </kbd>
              )}
            </button>
          );
        })}
      </div>
      {reveal && <Result reveal={reveal} nextRef={nextRef} onNext={onNext} />}
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}

function Result({ reveal, nextRef, onNext }: { reveal: Reveal; nextRef: RefObject<HTMLButtonElement | null>; onNext: () => void }) {
  const { question, result, action } = reveal;
  const split = result.callRaiseSplit;
  const chart = { raiseLabel: question.options.find((option) => option.action === 'raise')?.label };
  return (
    <section className="practise-result panel" aria-label="Result">
      <div className="practise-result-top">
        <GradeBadge grade={result.grade} />
        <p>
          <b>{result.correct ? 'Right.' : 'Wrong.'}</b> You chose {optionLabel(question, action)}. {result.sharesText}
        </p>
      </div>
      <div className="practise-result-body">
        {split && (
          <p className="vr-split">
            Call <b className="font-num">{formatShare(split.call)}</b> and {shortActionName(chart, 'raise')}{' '}
            <b className="font-num">{formatShare(split.raise)}</b>
          </p>
        )}
        {question.isClose && <p className="practise-result-close">{vsRaiseCloseText()}.</p>}
      </div>
      <div className="practise-result-actions">
        <button ref={nextRef} type="button" onClick={onNext} className="practise-btn btn-metal focus-ring">
          Next hand
          <kbd className="keycap" aria-hidden="true">
            Space
          </kbd>
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// End of a session
// ---------------------------------------------------------------------------

function Summary({ session, onAgain, onChange }: { session: VsRaiseSession; onAgain: () => void; onChange: () => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);
  const summary = summariseVsRaise(session);
  const { firstAttempts, correct, accuracyPct, missed, counts } = summary;
  return (
    <div className="practise-summary">
      <div className="practise-summary-main">
        <section className="practise-summary-hero panel" aria-labelledby="vr-finished">
          <h2 id="vr-finished" ref={headingRef} tabIndex={-1} className="practise-summary-title outline-none">
            Session finished
          </h2>
          <p className="practise-summary-score display font-num">{accuracyPct === null ? 'No answers' : `${accuracyPct}%`}</p>
          <p className="practise-summary-line">
            You got {correct} of {firstAttempts} right the first time. Best and Fine count as right.
          </p>
          <p className="practise-summary-note">Second looks at missed hands are not counted.</p>
          <ul className="practise-summary-counts">
            {(['best', 'fine', 'rarely', 'mistake'] as const).map((grade) => (
              <li key={grade}>
                <GradeBadge grade={grade} />
                <span className="font-num">{counts[grade]}</span>
              </li>
            ))}
          </ul>
          <div className="practise-summary-actions">
            <button type="button" onClick={onAgain} className={PRIMARY_BUTTON}>
              New session
            </button>
            <button type="button" onClick={onChange} className={SECONDARY_BUTTON}>
              Change spot
            </button>
          </div>
        </section>

        <section aria-labelledby="vr-missed" className="practise-missed">
          <h3 id="vr-missed" className="practise-section-title">
            Hands to review
          </h3>
          {missed.length === 0 ? (
            <p className="practise-card-lede">You did not miss any hand this time.</p>
          ) : (
            <ul className="practise-missed-list">
              {missed.map(({ question, answer, result }) => (
                <li key={question.id} className="practise-missed-item panel">
                  <div className="flex items-center gap-3">
                    <HandCards faces={question.faces} compact />
                    <div className="min-w-0">
                      <p className="text-[0.9375rem] font-semibold">
                        <span className="font-num">{question.hand}</span>, {question.heroSeat} against {question.villainSeat}
                      </p>
                      <p className="text-sm text-[var(--ink-muted)]">{question.prompt}</p>
                    </div>
                  </div>
                  <p className="practise-missed-text">
                    You chose {optionLabel(question, answer)} ({GRADE_LABEL[result.grade]}). {result.sharesText}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <section aria-labelledby="vr-key" className="practise-card practise-summary-key panel">
        <h3 id="vr-key" className="practise-card-title">
          How answers are graded
        </h3>
        <div className="mt-3">
          <GradeKey />
        </div>
      </section>
    </div>
  );
}
