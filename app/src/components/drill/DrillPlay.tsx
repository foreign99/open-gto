import type { HandFrequencies } from '@schema/preflop.types';
import { Grid3x3 } from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { classifyOpen } from '../../lib/charts';
import { closeDecisionText, describeEvGap } from '../../lib/close-mark';
import {
  answerFrequency,
  describeRaiseFrequency,
  drillSeats,
  isCorrect,
  type Attempt,
  type DrillCard,
  type Grade,
  type OpenAnswer,
  type SessionStatus,
} from '../../lib/drill';
import type { EntryTarget } from '../../lib/basics-entry';
import { explainHand } from '../../lib/explain';
import { OPEN_STATE_LABEL, openStateStyle } from '../../lib/open-state-style';
import { formatPercent } from '../../lib/preflop';
import { BasicsEntry } from '../basics/BasicsEntry';
import { TableScene } from '../table/SeatTable';
import { ChartDialog } from './ChartDialog';
import { GradeBadge } from './GradeKey';
import { ANSWER_LABEL, GRADE_LABEL } from './grade-text';
import { GradingDisclosure } from './GradingDisclosure';
import { OfferCard, offerTitle } from './OfferCard';
import { cardName, HandCards, SUIT_SYMBOL, SuitText } from './PlayingCard';
import { raiseSizeText, SEAT_INFO, toActText } from './seat-info';
import { SessionHud } from './SessionHud';

/** What was just answered, shown until the player moves on. */
export interface Reveal {
  card: DrillCard;
  answer: OpenAnswer;
  grade: Grade;
}

interface DrillPlayProps {
  card: DrillCard;
  status: SessionStatus;
  /** Every answer given so far in this session, for the bar over the table. */
  attempts: readonly Attempt[];
  reveal: Reveal | null;
  /** The whole chart a card was dealt from, for the "See the chart" dialog. */
  handsFor: (card: DrillCard) => Record<string, HandFrequencies> | null;
  onAnswer: (answer: OpenAnswer) => void;
  onNext: () => void;
  /** Ends the session early and goes back to the setup. */
  onLeave: () => void;
  /** A quiet line under the answers while a hand waits, such as the placeholder notice. */
  notice?: ReactNode;
  /** The struggle offer for the hand on show: how many misses it counts, or null for none. */
  offerMisses?: number | null;
  /** An entry into the basics was followed: the screen saves the drill and a return ticket. */
  onOpenBasics?: (target: EntryTarget) => void;
  onDismissOffer?: () => void;
}

/** The blinds every opening spot starts with, in big blinds. */
const BLINDS: Readonly<Record<string, string>> = { SB: '0.5 BB', BB: '1 BB' };
const POT_TEXT = 'Pot 1.5 BB';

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

/** The table in words, for the picture's accessible name. */
function tableLabel(card: DrillCard, seats: readonly string[]): string {
  const folded = seats.indexOf(card.seat);
  const before =
    folded === 0
      ? 'Nobody acts before you.'
      : `${folded} ${folded === 1 ? 'player has' : 'players have'} folded before you.`;
  return `Table with ${seats.length} seats. Your seat: ${SEAT_INFO[card.seat].name}. ${before} ${toActText(card.seat, card.format)}.`;
}

/** The table from the player's own chair, with the two cards in front of it, under a soft light. */
function TableView({ card }: { card: DrillCard }) {
  const seats = [...drillSeats(card.format), 'BB'];
  return (
    <div className="practise-stage">
      <TableScene
        seats={seats}
        hero={card.seat}
        label={tableLabel(card, seats)}
        bets={BLINDS}
        centre={<span className="practise-pot font-num">{POT_TEXT}</span>}
      >
        {/* Keyed by card, so each new hand is dealt in. */}
        <HandCards key={card.id} faces={card.faces} />
      </TableScene>
    </div>
  );
}

/** The spot in one small line, then the question. */
function Prompt({ card }: { card: DrillCard }) {
  const isFirst = drillSeats(card.format).indexOf(card.seat) === 0;
  return (
    <div className="practise-prompt">
      <p className="eyebrow">
        {SEAT_INFO[card.seat].name} · {isFirst ? 'first to act' : 'folded to you'} ·{' '}
        {toActText(card.seat, card.format)}
      </p>
      <h2 className="practise-prompt-title display">Raise or fold?</h2>
    </div>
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
 * was and shows how often the solver takes that action, as a number and a bar along its foot.
 */
function AnswerButton({ action, card, reveal, onAnswer, buttonRef }: AnswerButtonProps) {
  const key = action === 'raise' ? 'R' : 'F';
  const share = answerFrequency(card.raisePct, action, card.foldPct);
  return (
    <button
      ref={buttonRef}
      type="button"
      data-kind={action}
      data-chosen={reveal ? reveal.answer === action : undefined}
      aria-keyshortcuts={key}
      disabled={reveal !== null}
      onClick={() => onAnswer(action)}
      className="practise-answer"
    >
      <span>
        {ANSWER_LABEL[action]}
        {action === 'raise' && <span className="practise-answer-size"> {raiseSizeText(card.raiseLabel)}</span>}
      </span>
      {reveal ? (
        <>
          <span className="practise-answer-pct font-num" aria-hidden="true">
            {formatPercent(share)}
          </span>
          <i className="practise-answer-fill" style={{ '--share': `${share}%` } as CSSProperties} aria-hidden="true" />
        </>
      ) : (
        <kbd className="keycap" aria-hidden="true">
          {key}
        </kbd>
      )}
    </button>
  );
}

/** Where the hand sits on the chart, as a coloured chip and in words. */
function ChartPlace({ card }: { card: DrillCard }) {
  const state = classifyOpen(card.raisePct);
  const chip = openStateStyle(state, card.raisePct);
  return (
    <p className="practise-result-place">
      <span style={chip.style} className={`practise-hand-chip font-num ${chip.className}`}>
        {card.hand}
      </span>
      <span>On the chart: {OPEN_STATE_LABEL[state]}</span>
    </p>
  );
}

/** The reason, in the words of explain.ts, with the suits coloured. */
function Explanation({ card }: { card: DrillCard }) {
  const handLabel = card.faces.map((face) => `${face.rank}${SUIT_SYMBOL[face.suit]}`).join('');
  const text = explainHand({
    seat: card.seat,
    hand: card.hand,
    raisePct: card.raisePct,
    openSizeBb: card.openSizeBb,
    format: card.format,
    handLabel,
    close: card.isClose,
  });
  return (
    <p className="practise-result-why">
      <SuitText text={text} />
    </p>
  );
}

interface ResultPanelProps {
  reveal: Reveal;
  nextRef: RefObject<HTMLButtonElement | null>;
  canShowChart: boolean;
  onShowChart: () => void;
  onNext: () => void;
  /** Shows the struggle offer in the panel when set. */
  offerMisses?: number | null;
  onOpenBasics?: (target: EntryTarget) => void;
  onDismissOffer?: () => void;
}

/** After an answer: the grade, what the solver does, why, and the way on. */
export function ResultPanel({
  reveal,
  nextRef,
  canShowChart,
  onShowChart,
  onNext,
  offerMisses = null,
  onOpenBasics,
  onDismissOffer,
}: ResultPanelProps) {
  const { card } = reveal;
  const gapText = describeEvGap(card.evGapBb);
  // "Not now" removes the card it sits in, so focus moves on to the way on instead of the page.
  const dismissOffer = () => {
    onDismissOffer?.();
    nextRef.current?.focus({ preventScroll: true });
  };
  return (
    <section className="practise-result panel" aria-label="Result">
      <div className="practise-result-top">
        <GradeBadge grade={reveal.grade} />
        <p>
          <b>You chose {ANSWER_LABEL[reveal.answer]}.</b> <span>{describeRaiseFrequency(card.raisePct)}</span>
        </p>
      </div>
      <div className="practise-result-body">
        <ChartPlace card={card} />
        {card.isClose && (
          <p className="practise-result-close">
            <b>{closeDecisionText()}.</b> Either answer is fine here.
            {gapText && <span> {gapText}</span>}
          </p>
        )}
        <Explanation card={card} />
        {offerMisses !== null && (
          <OfferCard misses={offerMisses} onTake={(target) => onOpenBasics?.(target)} onDismiss={dismissOffer} />
        )}
        {offerMisses === null && !isCorrect(reveal.grade) && (
          <BasicsEntry screen="practise-result" variant="text" label="Not sure why? Start from the basics" onOpen={onOpenBasics} />
        )}
      </div>
      <div className="practise-result-actions">
        {canShowChart && (
          <button type="button" onClick={onShowChart} className="practise-btn btn-quiet focus-ring">
            <Grid3x3 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            See the chart
          </button>
        )}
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

/**
 * One hand: the session bar, the table and the two cards, the question and the two answers.
 * Once answered, the answers show how often the solver takes each, and the result slides up.
 */
export function DrillPlay({
  card,
  status,
  attempts,
  reveal,
  handsFor,
  onAnswer,
  onNext,
  onLeave,
  notice,
  offerMisses = null,
  onOpenBasics,
  onDismissOffer,
}: DrillPlayProps) {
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
  const offerNote = reveal && offerMisses !== null ? ` ${offerTitle(offerMisses)} Start from the basics is below.` : '';
  const announcement = reveal
    ? `${GRADE_LABEL[reveal.grade]}. ${describeRaiseFrequency(reveal.card.raisePct)}${offerNote}`
    : `${SEAT_INFO[shown.seat].name}. ${cardName(card.faces[0])} and ${cardName(card.faces[1])}. Raise or fold?`;

  return (
    <div ref={containerRef} className="practise-play" data-answered={reveal !== null}>
      <SessionHud
        label={label}
        isCount={!isSecondLook}
        status={status}
        attempts={attempts}
        isAsking={!reveal && !status.retry}
        onLeave={onLeave}
      />
      <TableView card={shown} />
      {!reveal && <Prompt card={shown} />}
      <div className="practise-answers">
        <AnswerButton action="fold" card={shown} reveal={reveal} onAnswer={onAnswer} />
        <AnswerButton action="raise" card={shown} reveal={reveal} onAnswer={onAnswer} buttonRef={raiseRef} />
      </div>
      {reveal ? (
        <ResultPanel
          reveal={reveal}
          nextRef={nextRef}
          canShowChart={hands !== null}
          onShowChart={() => setChartOpen(true)}
          onNext={onNext}
          offerMisses={offerMisses}
          onOpenBasics={onOpenBasics}
          onDismissOffer={onDismissOffer}
        />
      ) : (
        <div className="practise-under">
          {notice}
          <GradingDisclosure />
          <BasicsEntry screen="practise-hand" variant="text" onOpen={onOpenBasics} />
        </div>
      )}

      {hands !== null && (
        <ChartDialog card={shown} hands={hands} isOpen={chartOpen && reveal !== null} onClose={() => setChartOpen(false)} />
      )}

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>
    </div>
  );
}
