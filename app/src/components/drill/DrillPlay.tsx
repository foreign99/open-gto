import type { HandFrequencies } from '@schema/preflop.types';
import { ArrowLeft, Check, Grid3x3, X } from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { classifyOpen } from '../../lib/charts';
import {
  answerFrequency,
  bestAnswer,
  describeRaiseFrequency,
  drillSeats,
  isCorrect,
  type DrillCard,
  type Grade,
  type OpenAnswer,
  type SessionStatus,
} from '../../lib/drill';
import { explainHand } from '../../lib/explain';
import { OPEN_STATE_LABEL, openStateStyle } from '../../lib/open-state-style';
import { formatPercent } from '../../lib/preflop';
import { TableScene } from '../table/SeatTable';
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from './buttons';
import { ChartDialog } from './ChartDialog';
import { GradeBadge, GradeKey } from './GradeKey';
import { ANSWER_LABEL, GRADE_LABEL } from './grade-text';
import { cardName, HandCards, SUIT_SYMBOL, SuitText } from './PlayingCard';
import { raiseSizeText, SEAT_INFO, toActText } from './seat-info';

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
  /** The whole chart a card was dealt from, for the "See the chart" dialog. */
  handsFor: (card: DrillCard) => Record<string, HandFrequencies> | null;
  onAnswer: (answer: OpenAnswer) => void;
  onNext: () => void;
  /** Ends the session early and goes back to the setup. */
  onLeave: () => void;
}

/** The blinds every opening spot starts with, in big blinds. */
const BLINDS: Readonly<Record<string, string>> = { SB: '0.5 BB', BB: '1 BB' };
const POT_TEXT = 'Pot 1.5 BB';
const BLINDS_STEP = { seat: 'Blinds', what: '0.5 and 1', kind: 'post' } as const;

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

/** The session's place and a way out: "Hand 3 of 20" over a thin bar. */
function PlayHead({
  label,
  isCount,
  status,
  onLeave,
}: {
  label: string;
  /** True when the label is a plain count such as "3 of 20", which reads better after "Hand". */
  isCount: boolean;
  status: SessionStatus;
  onLeave: () => void;
}) {
  return (
    <div className="practise-play-head">
      <button type="button" onClick={onLeave} aria-label="Leave this session" className="practise-leave focus-ring">
        <ArrowLeft className="h-5 w-5" aria-hidden="true" />
      </button>
      <div className="min-w-0 text-center">
        <p className="text-base font-bold">
          {isCount && <span className="font-normal text-[var(--ink-muted)]">Hand </span>}
          <span>{label}</span>
        </p>
        <div className="practise-bar mx-auto mt-2" aria-hidden="true">
          <span style={{ width: `${(status.done / Math.max(status.total, 1)) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}

/** The table in words, for the picture's accessible name. */
function tableLabel(card: DrillCard, seats: readonly string[]): string {
  const folded = seats.indexOf(card.seat);
  const before =
    folded === 0
      ? 'Nobody acts before you.'
      : `${folded} ${folded === 1 ? 'player has' : 'players have'} folded before you.`;
  return `Table with ${seats.length} seats. Your seat: ${SEAT_INFO[card.seat].name}. ${before} ${toActText(card.seat, card.format)}.`;
}

/** The table from the player's own chair, with the two cards in front of it. */
function TableView({ card }: { card: DrillCard }) {
  const seats = [...drillSeats(card.format), 'BB'];
  return (
    <TableScene
      seats={seats}
      hero={card.seat}
      label={tableLabel(card, seats)}
      bets={BLINDS}
      centre={<span className="font-mono-num">{POT_TEXT}</span>}
    >
      {/* Keyed by card, so each new hand is dealt in. */}
      <HandCards key={card.id} faces={card.faces} />
    </TableScene>
  );
}

interface Step {
  seat: string;
  what: string;
  kind: 'post' | 'fold' | 'you';
}

/** What has happened so far, in order: the blinds, the folds, then the player's turn. */
function stepsBefore(card: DrillCard): Step[] {
  const seats = drillSeats(card.format);
  const folded = seats.slice(0, seats.indexOf(card.seat));
  const you: Step = { seat: card.seat, what: 'your turn', kind: 'you' };
  if (folded.length === 0) return [BLINDS_STEP, you];
  // One fold is named; more are counted, so the strip stays on one line on a phone.
  const folds: Step =
    folded.length === 1
      ? { seat: folded[0], what: 'folds', kind: 'fold' }
      : { seat: `${folded.length} seats`, what: 'fold', kind: 'fold' };
  return [BLINDS_STEP, folds, you];
}

function ActionStrip({ card }: { card: DrillCard }) {
  return (
    <ol aria-label="The hand so far" className="practise-steps">
      {stepsBefore(card).map((step) => (
        <li key={`${step.seat}:${step.what}`} data-kind={step.kind} className="practise-step">
          <span className="practise-step-seat font-mono-num">{step.seat}</span>
          <span>{step.what}</span>
        </li>
      ))}
    </ol>
  );
}

/** The spot in one line: where you sit and who is left. */
function SpotLine({ card }: { card: DrillCard }) {
  const info = SEAT_INFO[card.seat];
  return (
    <p className="practise-spot">
      <span className="font-bold text-[var(--ink-primary)]">{info.name}, folded to you.</span>{' '}
      <span>{toActText(card.seat, card.format)}</span>
    </p>
  );
}

/** How often the solver takes one action, shown on its button once the player has answered. */
function FrequencyBadge({ card, action, reveal }: { card: DrillCard; action: OpenAnswer; reveal: Reveal }) {
  const share = answerFrequency(card.raisePct, action, card.foldPct);
  const isBest = bestAnswer(card.raisePct, card.foldPct) === action;
  const isWrongPick = reveal.answer === action && !isCorrect(reveal.grade);
  const Icon = isBest ? Check : isWrongPick ? X : null;
  return (
    <span className="practise-answer-share font-mono-num" data-best={isBest} aria-hidden="true">
      {Icon && <Icon className="h-3.5 w-3.5" />}
      {formatPercent(share)}
    </span>
  );
}

interface AnswerButtonProps {
  action: OpenAnswer;
  card: DrillCard;
  reveal: Reveal | null;
  onAnswer: (answer: OpenAnswer) => void;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}

/**
 * One answer. Before the answer it is a button with its key; afterwards it stays where it
 * was and shows how often the solver takes that action, so nothing jumps.
 */
function AnswerButton({ action, card, reveal, onAnswer, buttonRef }: AnswerButtonProps) {
  const key = action === 'raise' ? 'R' : 'F';
  return (
    <button
      ref={buttonRef}
      type="button"
      data-kind={action}
      data-chosen={reveal ? reveal.answer === action : undefined}
      data-best={reveal ? bestAnswer(card.raisePct, card.foldPct) === action : undefined}
      aria-keyshortcuts={key}
      disabled={reveal !== null}
      onClick={() => onAnswer(action)}
      className="practise-answer"
    >
      {reveal && <FrequencyBadge card={card} action={action} reveal={reveal} />}
      <span>
        {ANSWER_LABEL[action]}
        {action === 'raise' && <span className="practise-answer-size"> {raiseSizeText(card.raiseLabel)}</span>}
      </span>
      {!reveal && (
        <span className="practise-key font-mono-num" aria-hidden="true">
          {key}
        </span>
      )}
    </button>
  );
}

/** The grade and what was chosen, straight under the answers. */
function Verdict({ reveal }: { reveal: Reveal }) {
  return (
    <div className="practise-reveal flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
      <GradeBadge grade={reveal.grade} />
      <span className="text-sm text-[var(--ink-muted)]">You chose {ANSWER_LABEL[reveal.answer]}.</span>
    </div>
  );
}

/** Why: where the hand sits on the chart, how often the solver raises it, and the reason. */
function RevealDetail({ reveal }: { reveal: Reveal }) {
  const { card } = reveal;
  const state = classifyOpen(card.raisePct);
  const chip = openStateStyle(state, card.raisePct);
  return (
    <div className="practise-reveal rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
      <div className="flex items-center gap-3">
        <span
          style={chip.style}
          className={`font-mono-num inline-flex min-h-10 min-w-14 items-center justify-center rounded-[4px] px-2 text-base font-bold ${chip.className}`}
        >
          {card.hand}
        </span>
        <span className="text-sm font-semibold">On the chart: {OPEN_STATE_LABEL[state]}</span>
      </div>
      <p className="mt-3 text-base">{describeRaiseFrequency(card.raisePct)}</p>
      <p className="mt-2 text-base text-[var(--ink-muted)]">
        <SuitText
          text={explainHand({
            seat: card.seat,
            hand: card.hand,
            raisePct: card.raisePct,
            openSizeBb: card.openSizeBb,
            format: card.format,
            handLabel: card.faces.map((face) => `${face.rank}${SUIT_SYMBOL[face.suit]}`).join(''),
          })}
        />
      </p>
    </div>
  );
}

/** After an answer: look at the whole chart, or go on. */
function AfterAnswer({
  nextRef,
  canShowChart,
  onShowChart,
  onNext,
}: {
  nextRef: RefObject<HTMLButtonElement | null>;
  canShowChart: boolean;
  onShowChart: () => void;
  onNext: () => void;
}) {
  return (
    <div className="practise-after">
      {canShowChart && (
        <button type="button" onClick={onShowChart} className={SECONDARY_BUTTON}>
          <Grid3x3 className="mr-2 h-4 w-4" aria-hidden="true" />
          See the chart
        </button>
      )}
      <button ref={nextRef} type="button" onClick={onNext} className={PRIMARY_BUTTON}>
        Next
        <span className="practise-key font-mono-num ml-3" aria-hidden="true">
          Space
        </span>
      </button>
    </div>
  );
}

/**
 * One hand: the table and the two cards, the two answers, then in the same place how often
 * the solver takes each, the grade and the reason.
 */
export function DrillPlay({ card, status, reveal, handsFor, onAnswer, onNext, onLeave }: DrillPlayProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const raiseRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [chartOpen, setChartOpen] = useState(false);
  useDrillKeys(containerRef, reveal, onAnswer, onNext);

  // After answering, focus Next. For a new card, focus Raise.
  const shownId = reveal ? `${reveal.card.id}:answered` : card.id;
  useEffect(() => {
    (reveal ? nextRef : raiseRef).current?.focus({ preventScroll: true });
  }, [shownId, reveal]);

  const shown = reveal?.card ?? card;
  const hands = handsFor(shown);
  const position = status.done + (reveal ? 0 : 1);
  const isSecondLook = status.retry && !reveal;
  const label = isSecondLook
    ? `Second look at a missed hand (${status.done} of ${status.total} done)`
    : `${Math.min(Math.max(position, 1), status.total)} of ${status.total}`;
  const announcement = reveal
    ? `${GRADE_LABEL[reveal.grade]}. ${describeRaiseFrequency(reveal.card.raisePct)}`
    : `${SEAT_INFO[shown.seat].name}. ${cardName(card.faces[0])} and ${cardName(card.faces[1])}. Raise or fold?`;

  return (
    <div ref={containerRef} className="practise-play">
      <div className="practise-play-main">
        <PlayHead label={label} isCount={!isSecondLook} status={status} onLeave={onLeave} />
        <TableView card={shown} />
        <ActionStrip card={shown} />
        <SpotLine card={shown} />
        <div className="practise-answers">
          <AnswerButton action="fold" card={shown} reveal={reveal} onAnswer={onAnswer} />
          <AnswerButton action="raise" card={shown} reveal={reveal} onAnswer={onAnswer} buttonRef={raiseRef} />
        </div>
        {reveal && (
          <>
            <Verdict reveal={reveal} />
            <AfterAnswer
              nextRef={nextRef}
              canShowChart={hands !== null}
              onShowChart={() => setChartOpen(true)}
              onNext={onNext}
            />
          </>
        )}
      </div>

      <div className="practise-play-side">
        {reveal && <RevealDetail reveal={reveal} />}
        <aside className="practise-play-key" aria-labelledby="practise-play-key-title">
          <h2 id="practise-play-key-title" className="text-lg font-bold">
            How answers are graded
          </h2>
          <div className="mt-2">
            <GradeKey />
          </div>
        </aside>
      </div>

      {hands !== null && (
        <ChartDialog card={shown} hands={hands} isOpen={chartOpen && reveal !== null} onClose={() => setChartOpen(false)} />
      )}

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}
