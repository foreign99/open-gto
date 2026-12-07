import { useEffect, useRef, type RefObject } from 'react';
import { classifyOpen } from '../../lib/charts';
import { describeRaiseFrequency, type DrillCard, type Grade, type OpenAnswer, type SessionStatus } from '../../lib/drill';
import { explainHand } from '../../lib/explain';
import { OPEN_STATE_LABEL, openStateStyle } from '../../lib/open-state-style';
import { PRIMARY_BUTTON } from './buttons';
import { GradeBadge } from './GradeKey';
import { ANSWER_LABEL, GRADE_LABEL } from './grade-text';
import { cardName, HandCards, SUIT_SYMBOL } from './PlayingCard';
import { questionText, raiseSizeText, SEAT_INFO, toActText } from './seat-info';

/** What was just answered, shown until the player moves on. */
export interface Reveal {
  card: DrillCard;
  answer: OpenAnswer;
  grade: Grade;
}

interface DrillPlayProps {
  card: DrillCard;
  status: SessionStatus;
  reveal: Reveal | null;
  onAnswer: (answer: OpenAnswer) => void;
  onNext: () => void;
}

const INTERACTIVE = 'a, button, input, select, textarea, summary, [role="button"]';

function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

/**
 * R, F, Space and Enter, when focus is in the drill (or on the page itself) and not in a
 * text field, and no modifier key is held. Space and Enter on a focused button or link are
 * left to the browser so they do not fire twice.
 */
function useDrillKeys(
  container: RefObject<HTMLElement | null>,
  reveal: Reveal | null,
  onAnswer: (answer: OpenAnswer) => void,
  onNext: () => void,
) {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // A held Enter would click Next, then the Raise button that takes its place.
      const inside = container.current?.contains(event.target as Node) ?? false;
      if (event.repeat && inside && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        return;
      }
      if (event.isComposing) return;
      // The Quick Guide (and any modal) hides the card: its keys must not answer it.
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.repeat) return;
      const target = event.target;
      if (isTextField(target)) return;
      const inDrill = container.current?.contains(target as Node) ?? false;
      const outsideControl = target instanceof Element && !inDrill && target.closest(INTERACTIVE);
      if (outsideControl) return;
      const key = event.key.toLowerCase();
      if (!reveal && (key === 'r' || key === 'f')) {
        event.preventDefault();
        onAnswer(key === 'r' ? 'raise' : 'fold');
      } else if (reveal && (key === 'enter' || key === ' ')) {
        if (target instanceof Element && target.closest(INTERACTIVE)) return;
        event.preventDefault();
        onNext();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [container, reveal, onAnswer, onNext]);
}

function AnswerButtons({
  card,
  onAnswer,
  raiseRef,
}: {
  card: DrillCard;
  onAnswer: (answer: OpenAnswer) => void;
  raiseRef: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <div className="mt-6 flex gap-3">
      <button
        ref={raiseRef}
        type="button"
        data-kind="raise"
        aria-keyshortcuts="R"
        onClick={() => onAnswer('raise')}
        className="practise-answer"
      >
        <span>{ANSWER_LABEL.raise}</span>
        <span className="text-sm font-semibold">{raiseSizeText(card.raiseLabel)}</span>
        <span className="practise-key font-mono-num" aria-hidden="true">
          R
        </span>
      </button>
      <button
        type="button"
        data-kind="fold"
        aria-keyshortcuts="F"
        onClick={() => onAnswer('fold')}
        className="practise-answer"
      >
        <span>{ANSWER_LABEL.fold}</span>
        <span className="text-sm" aria-hidden="true">
          &nbsp;
        </span>
        <span className="practise-key font-mono-num" aria-hidden="true">
          F
        </span>
      </button>
    </div>
  );
}

function RevealPanel({ reveal }: { reveal: Reveal }) {
  const { card, answer, grade } = reveal;
  const state = classifyOpen(card.raisePct);
  const chip = openStateStyle(state);
  return (
    <div className="practise-reveal mt-6 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <GradeBadge grade={grade} />
        <span className="text-sm text-[var(--ink-muted)]">You chose {ANSWER_LABEL[answer]}.</span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <span
          style={chip.style}
          className={`font-mono-num inline-flex min-h-10 min-w-14 items-center justify-center rounded-lg border border-[var(--matrix-tray-border)] px-2 text-base font-semibold ${chip.className}`}
        >
          {card.hand}
        </span>
        <span className="text-sm font-semibold">On the chart: {OPEN_STATE_LABEL[state]}</span>
      </div>
      <p className="mt-3 text-base">{describeRaiseFrequency(card.raisePct)}</p>
      <p className="mt-2 text-base text-[var(--ink-muted)]">
        {explainHand({
          seat: card.seat,
          hand: card.hand,
          raisePct: card.raisePct,
          openSizeBb: card.openSizeBb,
          handLabel: card.faces.map((face) => `${face.rank}${SUIT_SYMBOL[face.suit]}`).join(''),
        })}
      </p>
    </div>
  );
}

/**
 * Next sticks just above the phone's bottom bar, so it stays in thumb reach however long
 * the explanation is. From tablet width the bottom bar is gone and it sticks to the edge.
 */
function NextBar({
  nextRef,
  onNext,
}: {
  nextRef: RefObject<HTMLButtonElement | null>;
  onNext: () => void;
}) {
  return (
    <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px))] z-20 -mx-4 mt-4 bg-[var(--bg-canvas)] px-4 py-3 md:bottom-0">
      <button ref={nextRef} type="button" onClick={onNext} className={`${PRIMARY_BUTTON} w-full`}>
        Next
        <span className="practise-key font-mono-num ml-3" aria-hidden="true">
          Space
        </span>
      </button>
    </div>
  );
}

/** One card: the question, then (after answering) the grade, the chart state and why. */
export function DrillPlay({ card, status, reveal, onAnswer, onNext }: DrillPlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const raiseRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  useDrillKeys(containerRef, reveal, onAnswer, onNext);

  // After answering, focus Next. For a new card, focus Raise.
  const shownId = reveal ? `${reveal.card.id}:answered` : card.id;
  useEffect(() => {
    (reveal ? nextRef : raiseRef).current?.focus({ preventScroll: true });
  }, [shownId, reveal]);

  const shown = reveal?.card ?? card;
  const info = SEAT_INFO[shown.seat];
  const position = status.done + (reveal ? 0 : 1);
  const label = status.retry && !reveal
    ? `Second look at a missed hand (${status.done} of ${status.total} done)`
    : `${Math.min(Math.max(position, 1), status.total)} of ${status.total}`;
  const announcement = reveal
    ? `${GRADE_LABEL[reveal.grade]}. ${describeRaiseFrequency(reveal.card.raisePct)}`
    : `${info.name}. ${cardName(card.faces[0])} and ${cardName(card.faces[1])}. Raise or fold?`;

  return (
    <div ref={containerRef}>
      <div className="flex items-center justify-between gap-3 text-sm text-[var(--ink-muted)]">
        <p className="font-semibold text-[var(--ink-primary)]">{label}</p>
        <p>{shown.openSizeBb}bb raise</p>
      </div>
      <div
        className="practise-bar mt-2"
        aria-hidden="true"
      >
        <span style={{ width: `${(status.done / Math.max(status.total, 1)) * 100}%` }} />
      </div>

      <p className="mt-5 text-lg font-bold">
        {shown.seat} <span className="font-normal text-[var(--ink-muted)]">({info.name}, {info.gloss})</span>
      </p>
      <p className="text-sm text-[var(--ink-muted)]">{toActText(shown.seat)}</p>

      <div className="mt-5">
        <HandCards faces={shown.faces} />
      </div>

      <p className="mt-5 text-center text-lg font-semibold">{questionText()}</p>

      {reveal ? (
        <>
          <RevealPanel reveal={reveal} />
          <NextBar nextRef={nextRef} onNext={onNext} />
        </>
      ) : (
        <AnswerButtons card={card} onAnswer={onAnswer} raiseRef={raiseRef} />
      )}

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}
