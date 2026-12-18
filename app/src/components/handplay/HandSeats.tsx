import { useEffect, useRef } from 'react';
import { actionKind } from '../../lib/action-kind';
import { NOT_SOLVED_HINT, type PlayAction, type PlayOption, type PlaySeat, type PlayState } from '../../lib/hand-play';
import { bb } from '../../lib/hand-play-view';
import { formatShare, seatSubject } from '../../lib/vs-raise-labels';
import '../../styles/hand-play.css';

interface HandSeatsProps {
  state: PlayState;
  /** Take `action` at the decision with this index. The hand is replayed from there. */
  onPick: (stepIndex: number, action: PlayAction) => void;
  /** True when this pick leads to a spot with no chart. Such a chip is dimmed and cannot be picked. */
  isUnsolved?: (stepIndex: number, action: PlayAction) => boolean;
  onStartOver: () => void;
}

type Unsolved = (stepIndex: number, action: PlayAction) => boolean;
const ALL_SOLVED: Unsolved = () => false;

const STEP_NAMES: Record<string, string> = {
  open: 'Opening',
  'facing-open': 'Facing the raise',
  'facing-3bet': 'Facing the three-bet',
  'facing-allin': 'Facing the all-in',
};

/** The seats in acting order. Each shows what it did as small chips; the picked one is filled. */
export function HandSeats({ state, onPick, isUnsolved = ALL_SOLVED, onStartOver }: HandSeatsProps) {
  const list = useRef<HTMLOListElement | null>(null);
  const picked = useRef(false);

  // After a pick the seat to act has changed. Focus goes to its first chip so the keyboard can carry on.
  useEffect(() => {
    if (!picked.current) return;
    picked.current = false;
    list.current?.querySelector<HTMLElement>('[data-acting] button:not(:disabled)')?.focus();
  }, [state.steps.length]);

  const pick = (index: number, action: PlayAction) => {
    picked.current = true;
    onPick(index, action);
  };

  return (
    <section aria-labelledby="hp-hand-heading" className="hp-panel hp-seats" data-seats={state.seats.length}>
      <div className="hp-head">
        <h2 id="hp-hand-heading" className="hp-h">
          The hand
        </h2>
        <button type="button" className="hp-link focus-ring" onClick={onStartOver}>
          Start over
        </button>
      </div>
      <ol ref={list} className="hp-seat-list">
        {state.seats.map((seat) => (
          <SeatRow key={seat.seat} seat={seat} state={state} onPick={pick} isUnsolved={isUnsolved} />
        ))}
      </ol>
    </section>
  );
}

interface SeatRowProps {
  seat: PlaySeat;
  state: PlayState;
  onPick: (index: number, action: PlayAction) => void;
  isUnsolved: Unsolved;
}

function SeatRow({ seat, state, onPick, isUnsolved }: SeatRowProps) {
  const acting = seat.isToAct && state.node;
  const steps: { index: number; node: PlayState['steps'][number]['node']; chosen: PlayAction | null }[] = seat.steps.map((s) => ({
    index: s.index,
    node: s.node,
    chosen: s.action,
  }));
  if (acting && state.node) steps.push({ index: state.steps.length, node: state.node, chosen: null });
  const many = steps.length > 1;
  return (
    <li
      className="hp-seat"
      data-folded={seat.folded && !seat.steps.some((s) => s.action !== 'fold') ? '' : undefined}
      data-acting={acting ? '' : undefined}
    >
      <div className="hp-seat-head">
        <span className="hp-seat-name">{seatSubject(seat.seat)}</span>
        {acting && <span className="hp-seat-flag">To act</span>}
        <span className="hp-seat-stack font-num">{bb(seat.stack)}</span>
      </div>
      {steps.map((step) => (
        <div
          key={step.index}
          role="group"
          aria-label={`${seatSubject(seat.seat)}${many ? `, ${STEP_NAMES[step.node.kind].toLowerCase()}` : ''}`}
          className="hp-step"
        >
          {many && <span className="hp-step-name">{STEP_NAMES[step.node.kind]}</span>}
          <div className="hp-chips">
            {step.node.options.map((option) => (
              <Chip
                key={option.action}
                option={option}
                chosen={step.chosen === option.action}
                unsolved={step.chosen !== option.action && isUnsolved(step.index, option.action)}
                onPick={() => onPick(step.index, option.action)}
              />
            ))}
          </div>
        </div>
      ))}
      {seat.note && <p className="hp-seat-note">{seat.note}</p>}
    </li>
  );
}

function Chip({ option, chosen, unsolved, onPick }: { option: PlayOption; chosen: boolean; unsolved: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      className="hp-chip focus-ring"
      data-kind={actionKind(option.action, option.label)}
      data-chosen={chosen ? '' : undefined}
      aria-pressed={chosen}
      disabled={unsolved}
      title={unsolved ? NOT_SOLVED_HINT : undefined}
      onClick={onPick}
    >
      <span className="hp-chip-name">{option.name}</span>
      {option.size && <span className="hp-chip-size font-num">{option.size}</span>}
      <span className="hp-chip-pct font-num" aria-hidden="true">
        {option.pct > 0 && option.pct < 1 ? '<1%' : formatShare(option.pct)}
      </span>
      <span className="sr-only">
        {formatShare(option.pct)}
        {unsolved ? `. ${NOT_SOLVED_HINT}` : ''}
      </span>
    </button>
  );
}
