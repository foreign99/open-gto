import { ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { actionKind } from '../../lib/action-kind';
import type { WalkAction, WalkOption } from '../../lib/preflop-walk';
import { seatSubject } from '../../lib/vs-raise-labels';
import type { BoxStatus, BoxStep, SeatBox } from '../../lib/walk-view';
import '../../styles/walk.css';

interface SeatBoxesProps {
  boxes: readonly SeatBox[];
  /** Take `action` at the decision that sits at `actionIndex`. The screen drops what came after. */
  onPick: (actionIndex: number, action: WalkAction) => void;
  onStartOver: () => void;
  /** One line of how to use the list, under its heading. */
  intro?: ReactNode;
}

/** From this width the list sits in the left column's scrolling part, under the table. */
const SCROLLING_COLUMN_QUERY = '(min-width: 1100px)';
const SCROLLING_COLUMN_SELECTOR = '.pf-side-scroll';
const COLUMN_EDGE_PX = 8;
const GREYED_HELP = 'Greyed actions are not solved yet. Select one to see why.';

const STATUS_WORD: Record<BoxStatus, string> = {
  acting: 'To act',
  done: '',
  assumed: 'Folds',
  waiting: 'Waiting',
  'not-reached': 'Not reached',
};

const hasGreyed = (boxes: readonly SeatBox[]) => boxes.some((box) => box.steps.some((step) => step.options.some((o) => !o.enabled)));

/** The seats in the order they act, one compact row each, with the seat's actions as small buttons. */
export function SeatBoxes({ boxes, onPick, onStartOver, intro }: SeatBoxesProps) {
  const baseId = useId();
  const [hint, setHint] = useState<string | null>(null);
  // Said aloud when a greyed button is pressed; focus alone reads the reason as its description.
  const [pressed, setPressed] = useState('');
  // The earlier step of a seat that acts twice is folded to one line; this one is reopened.
  const [reopened, setReopened] = useState<string | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);
  const actingSeat = boxes.find((box) => box.status === 'acting')?.seat ?? null;

  // In the left column the seat to act is kept in view, so a long list never hides it. Only the
  // column scrolls, never the page.
  useEffect(() => {
    if (!window.matchMedia(SCROLLING_COLUMN_QUERY).matches) return;
    const acting = listRef.current?.querySelector('[data-acting]');
    const column = acting?.closest<HTMLElement>(SCROLLING_COLUMN_SELECTOR);
    if (!acting || !column) return;
    const seat = acting.getBoundingClientRect();
    const view = column.getBoundingClientRect();
    if (seat.bottom > view.bottom) column.scrollTop += seat.bottom - view.bottom + COLUMN_EDGE_PX;
    else if (seat.top < view.top) column.scrollTop -= view.top - seat.top + COLUMN_EDGE_PX;
  }, [actingSeat]);

  const press = (option: WalkOption, actionIndex: number) => {
    if (option.enabled) {
      setHint(null);
      setReopened(null);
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
      {intro && <p className="pw-intro">{intro}</p>}
      <ol ref={listRef} className="pw-boxes">
        {boxes.map((box) => (
          <li key={box.seat} className="pw-box" data-status={box.status} data-acting={box.status === 'acting' ? '' : undefined}>
            <SeatBoxBody
              box={box}
              baseId={`${baseId}-${box.seat}`}
              reopened={reopened}
              onReopen={setReopened}
              onPress={press}
              onHint={setHint}
            />
          </li>
        ))}
      </ol>
      <p className="pw-hint">{hint ?? (hasGreyed(boxes) ? GREYED_HELP : '')}</p>
      <p role="status" className="sr-only">
        {pressed}
      </p>
    </section>
  );
}

interface BodyProps {
  box: SeatBox;
  baseId: string;
  reopened: string | null;
  onReopen: (key: string | null) => void;
  onPress: (option: WalkOption, actionIndex: number) => void;
  onHint: (text: string | null) => void;
}

function SeatBoxBody({ box, baseId, reopened, onReopen, onPress, onHint }: BodyProps) {
  const word = STATUS_WORD[box.status];
  return (
    <>
      <div className="pw-box-head">
        <span className="pw-box-name">{seatSubject(box.seat)}</span>
        {word && <span className="pw-box-status">{word}</span>}
      </div>
      {box.steps.length > 0 && (
        <div className="pw-box-steps">
          {box.steps.map((step) => (
            <Step
              key={step.actionIndex}
              box={box}
              step={step}
              baseId={baseId}
              folded={box.steps.length > 1 && !step.acting}
              reopened={reopened}
              onReopen={onReopen}
              onPress={onPress}
              onHint={onHint}
            />
          ))}
        </div>
      )}
    </>
  );
}

interface StepProps extends BodyProps {
  step: BoxStep;
  /** True for an earlier step of a seat that acts twice. */
  folded: boolean;
}

function groupName(box: SeatBox, step: BoxStep): string {
  const who = seatSubject(box.seat);
  const part = step.label ? `${who}, ${step.label.toLowerCase()}` : who;
  return step.acting ? `${who} to act` : part;
}

function Step({ box, step, baseId, folded, reopened, onReopen, onPress, onHint }: StepProps) {
  const groupId = `${baseId}-${step.actionIndex}`;
  const open = !folded || reopened === groupId;
  return (
    <>
      {folded && (
        <button
          type="button"
          className="pw-fold-toggle focus-ring"
          data-kind={step.chosen ? actionKind(step.chosen, step.summary) : undefined}
          aria-expanded={open}
          aria-controls={groupId}
          onClick={() => onReopen(open ? null : groupId)}
        >
          <span>{step.summary}</span>
          <ChevronDown aria-hidden="true" size={14} className="pw-fold-chevron" />
        </button>
      )}
      <div
        id={groupId}
        role="group"
        aria-label={groupName(box, step)}
        className="pw-step"
        data-acting={step.acting ? '' : undefined}
        hidden={!open}
      >
        {step.options.length === 0 && <p className="pw-box-note">Chart held back.</p>}
        {step.options.map((option) => (
          <ActionButton key={option.action} option={option} step={step} reasonBase={groupId} onPress={onPress} onHint={onHint} />
        ))}
      </div>
    </>
  );
}

interface ActionProps {
  option: WalkOption;
  step: BoxStep;
  reasonBase: string;
  onPress: (option: WalkOption, actionIndex: number) => void;
  onHint: (text: string | null) => void;
}

function ActionButton({ option, step, reasonBase, onPress, onHint }: ActionProps) {
  const reasonId = `${reasonBase}-${option.action}-reason`;
  const reason = option.reason ?? '';
  const chosen = step.chosen === option.action;
  const showReason = () => onHint(option.enabled ? null : reason);
  return (
    <div className="pw-option">
      <button
        type="button"
        data-walk-action={option.action}
        data-kind={actionKind(option.action, option.label)}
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
}
