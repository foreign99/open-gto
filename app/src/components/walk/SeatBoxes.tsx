import { useEffect, useId, useRef, useState } from 'react';
import type { WalkAction, WalkOption } from '../../lib/preflop-walk';
import { seatSubject } from '../../lib/vs-raise-labels';
import type { BoxStatus, BoxStep, SeatBox } from '../../lib/walk-view';
import '../../styles/walk.css';

interface SeatBoxesProps {
  boxes: readonly SeatBox[];
  /** Take `action` at the decision that sits at `actionIndex`. The screen drops what came after. */
  onPick: (actionIndex: number, action: WalkAction) => void;
  onStartOver: () => void;
}

/** The side padding of the row (0.75rem), so the first box keeps its edge. */
const ROW_PADDING_PX = 12;

const STATUS_WORD: Record<BoxStatus, string> = {
  acting: 'To act',
  done: '',
  assumed: 'Folds',
  waiting: 'Waiting',
  'not-reached': 'Not reached',
};

/** The seats in the order they act, each in its own box with its actions as buttons. */
export function SeatBoxes({ boxes, onPick, onStartOver }: SeatBoxesProps) {
  const baseId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  // Said aloud when a greyed button is pressed; focus alone reads the reason as its description.
  const [pressed, setPressed] = useState('');
  const actingSeat = boxes.find((box) => box.status === 'acting')?.seat ?? null;

  // The row scrolls inside its own box. Keep the seat to act in view, with the seat before it
  // when both fit, so a box is never cut to a sliver at the edge.
  useEffect(() => {
    const scroller = scrollRef.current;
    const acting = scroller?.querySelector<HTMLElement>('[data-acting]');
    if (!scroller || !acting || scroller.scrollWidth <= scroller.clientWidth) return;
    const before = acting.previousElementSibling as HTMLElement | null;
    const fitsBoth = before && acting.offsetLeft + acting.offsetWidth - before.offsetLeft <= scroller.clientWidth;
    const target = fitsBoth ? before : acting;
    scroller.scrollLeft += target.getBoundingClientRect().left - scroller.getBoundingClientRect().left - ROW_PADDING_PX;
  }, [actingSeat, boxes.length]);

  const press = (option: WalkOption, actionIndex: number) => {
    if (option.enabled) {
      setHint(null);
      onPick(actionIndex, option.action);
      return;
    }
    setHint(option.reason ?? null);
    setPressed(option.reason ?? '');
  };

  return (
    <section aria-label="Seats in order of action" className="pw-row">
      <div className="pw-row-head">
        <p className="eyebrow">Action by seat</p>
        <button type="button" onClick={onStartOver} className="pw-start-over focus-ring">
          Start over
        </button>
      </div>
      <div ref={scrollRef} className="pw-scroll">
        <ol className="pw-boxes">
          {boxes.map((box) => (
            <li key={box.seat} className="pw-box" data-status={box.status} data-acting={box.status === 'acting' ? '' : undefined}>
              <SeatBoxBody box={box} baseId={`${baseId}-${box.seat}`} onPress={press} onHint={setHint} />
            </li>
          ))}
        </ol>
      </div>
      <p className="pw-hint">{hint}</p>
      <p role="status" className="sr-only">
        {pressed}
      </p>
    </section>
  );
}

interface BodyProps {
  box: SeatBox;
  baseId: string;
  onPress: (option: WalkOption, actionIndex: number) => void;
  onHint: (text: string | null) => void;
}

function SeatBoxBody({ box, baseId, onPress, onHint }: BodyProps) {
  const word = STATUS_WORD[box.status];
  return (
    <>
      <div className="pw-box-head">
        <span className="pw-box-name">{seatSubject(box.seat)}</span>
        {word && <span className="pw-box-status">{word}</span>}
      </div>
      {box.steps.map((step) => (
        <StepButtons key={step.actionIndex} box={box} step={step} baseId={baseId} onPress={onPress} onHint={onHint} />
      ))}
      {box.steps.length === 0 && box.status === 'assumed' && <p className="pw-box-note">Folds, as the chart assumes.</p>}
    </>
  );
}

interface StepProps extends BodyProps {
  step: BoxStep;
}

function groupName(box: SeatBox, step: BoxStep): string {
  const who = seatSubject(box.seat);
  const part = step.label ? `${who}, ${step.label.toLowerCase()}` : who;
  return step.acting ? `${who} to act` : part;
}

function StepButtons({ box, step, baseId, onPress, onHint }: StepProps) {
  const groupId = `${baseId}-${step.actionIndex}`;
  return (
    <div role="group" aria-label={groupName(box, step)} className="pw-step" data-acting={step.acting ? '' : undefined}>
      {step.label && <p className="pw-step-label">{step.label}</p>}
      {step.options.length === 0 && <p className="pw-box-note">Chart held back.</p>}
      {step.options.map((option) => {
        const reasonId = `${groupId}-${option.action}-reason`;
        const reason = option.reason ?? '';
        const chosen = step.chosen === option.action;
        const showReason = () => onHint(option.enabled ? null : reason);
        return (
          <div key={option.action} className="pw-option">
            <button
              type="button"
              data-walk-action={option.action}
              data-chosen={chosen ? '' : undefined}
              aria-pressed={step.acting ? undefined : chosen}
              aria-disabled={option.enabled ? undefined : true}
              aria-describedby={option.enabled ? undefined : reasonId}
              className="pw-action focus-ring"
              onClick={() => onPress(option, step.actionIndex)}
              onFocus={showReason}
              onBlur={() => onHint(null)}
              onMouseEnter={showReason}
              onMouseLeave={() => onHint(null)}
            >
              <span>{option.label}</span>
              {option.pctText && <span className="font-num pw-action-pct">{option.pctText}</span>}
            </button>
            {!option.enabled && (
              <span id={reasonId} className="sr-only">
                {reason}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
