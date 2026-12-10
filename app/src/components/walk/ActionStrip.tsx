import { Fragment, useEffect, useId, useRef, useState, type RefObject } from 'react';
import { spellOutBigBlinds } from '../../lib/preflop';
import type { WalkOption, WalkState } from '../../lib/preflop-walk';
import { seatSubject } from '../../lib/vs-raise-labels';
import '../../styles/walk.css';

interface ActionStripProps {
  state: WalkState;
  onPick: (option: WalkOption) => void;
  /** Go back to the point where the chip's seat chose. */
  onBack: (actionIndex: number) => void;
  onStartOver: () => void;
  /** The group of action buttons, so the screen can move focus to its first button. */
  groupRef: RefObject<HTMLDivElement | null>;
}

/** The line so far as chips in the order the seats acted, and the buttons for the seat to act. */
export function ActionStrip({ state, onPick, onBack, onStartOver, groupRef }: ActionStripProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  // A long line scrolls inside its box; keep the latest chip in view.
  useEffect(() => {
    const box = scrollRef.current;
    if (box) box.scrollLeft = box.scrollWidth;
  }, [state.chips.length]);
  return (
    <section aria-label="The line so far" className="pw-line panel">
      <div className="pw-line-head">
        <p className="eyebrow">The line</p>
        <button type="button" onClick={onStartOver} className="pw-start-over focus-ring">
          Start over
        </button>
      </div>
      <div ref={scrollRef} className="pw-strip-scroll">
        <ol className="pw-strip">
          {state.chips.length === 0 && <li className="pw-strip-empty">Nobody has acted yet.</li>}
          {state.chips.map((chip, index) => (
            <li key={`${chip.seat}-${index}`}>
              {chip.actionIndex === null ? (
                <span className="pw-chip pw-chip-assumed">
                  <b>{chip.seat}</b> {chip.text}
                </span>
              ) : (
                <button
                  type="button"
                  className="pw-chip pw-chip-back focus-ring"
                  aria-label={`${seatSubject(chip.seat)}: ${spellOutBigBlinds(chip.text)}. Go back to this point.`}
                  onClick={() => onBack(chip.actionIndex as number)}
                >
                  <b>{chip.seat}</b> {chip.text}
                </button>
              )}
            </li>
          ))}
        </ol>
      </div>
      {state.seat && state.options.length > 0 && <ActionButtons state={state} onPick={onPick} groupRef={groupRef} />}
    </section>
  );
}

function ActionButtons({ state, onPick, groupRef }: Pick<ActionStripProps, 'state' | 'onPick' | 'groupRef'>) {
  const baseId = useId();
  const [hint, setHint] = useState<string | null>(null);
  // Said aloud when a greyed button is pressed; focus alone reads the reason as its description.
  const [pressed, setPressed] = useState('');
  const seat = state.seat as NonNullable<WalkState['seat']>;
  const clearHint = () => setHint(null);
  const press = (option: WalkOption) => {
    if (option.enabled) {
      onPick(option);
      return;
    }
    setHint(option.reason ?? null);
    setPressed(option.reason ?? '');
  };
  return (
    <div className="pw-act">
      <p id={`${baseId}-label`} className="pw-act-label">
        <b>{seatSubject(seat)}</b> to act
      </p>
      <div ref={groupRef} role="group" aria-labelledby={`${baseId}-label`} className="pw-actions">
        {state.options.map((option) => {
          const reasonId = `${baseId}-${option.action}-reason`;
          const reason = option.reason ?? '';
          return (
            <Fragment key={option.action}>
            <button
              type="button"
              data-walk-action={option.action}
              aria-disabled={option.enabled ? undefined : true}
              aria-describedby={option.enabled ? undefined : reasonId}
              className="pw-action focus-ring"
              onClick={() => press(option)}
              onFocus={() => setHint(option.enabled ? null : reason)}
              onBlur={clearHint}
              onMouseEnter={() => setHint(option.enabled ? null : reason)}
              onMouseLeave={clearHint}
            >
              <span>{option.label}</span>
              {option.pctText && <span className="font-num pw-action-pct">{option.pctText}</span>}
            </button>
            {!option.enabled && (
              <span id={reasonId} className="sr-only">
                {reason}
              </span>
            )}
            </Fragment>
          );
        })}
      </div>
      <p className="pw-hint">{hint}</p>
      <p role="status" className="sr-only">
        {pressed}
      </p>
    </div>
  );
}
