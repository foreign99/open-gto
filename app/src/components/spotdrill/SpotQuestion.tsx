import type { Ref } from 'react';
import { formatEv } from '../../lib/ev-view';
import type { DrillSpot, SpotAction, SpotHand, SpotOption } from '../../lib/drill-spot';
import { verdictTitle, type Verdict } from '../../lib/drill-spot-play';

/** "AJs (suited)", "77 (pair)", "T9o (offsuit)". */
export function handWithKind(hand: string): string {
  if (hand.length === 2) return `${hand} (pair)`;
  return `${hand} (${hand.endsWith('s') ? 'suited' : 'offsuit'})`;
}

function optionName(spot: DrillSpot, action: SpotAction): string {
  return spot.options.find((option) => option.action === action)?.name ?? action;
}

const lower = (text: string) => text.toLowerCase();

/** The line under the verdict: what the miss cost, or what each action is worth. */
export function whyLine(spot: DrillSpot, hand: SpotHand, verdict: Verdict): string {
  const name = (action: SpotAction) => lower(optionName(spot, action));
  const { ev } = hand;
  if (!ev) return `The solver plays ${name(verdict.mostPlayed)} ${Math.round(hand.shares[verdict.mostPlayed] ?? 0)}% of the time with this hand.`;
  if (!verdict.keepsStreak && verdict.costBb !== null && verdict.bestValueAction) {
    const cost = verdict.costBb < 0.005 ? 'under 0.01bb' : `about ${verdict.costBb.toFixed(2)}bb`;
    return `${optionName(spot, verdict.chosen)} gives up ${cost} compared with ${name(verdict.bestValueAction)}.`;
  }
  if (hand.close) return `This one is close. The top two actions are within ${spot.closeThresholdBb}bb of each other.`;
  const values = spot.options
    .filter((option) => option.action !== 'fold' && ev[option.action] !== undefined)
    .map((option) => `${lower(option.name)} ${formatEv(ev[option.action] ?? 0, 2)}`);
  return values.length > 0 ? `Compared with folding: ${values.join(', ')}.` : '';
}

interface ButtonProps {
  option: SpotOption;
  hand: SpotHand;
  verdict: Verdict | null;
  showValue: boolean;
  onAnswer: (action: SpotAction) => void;
}

function valueText(option: SpotOption, hand: SpotHand): string | null {
  if (!hand.ev) return null;
  if (option.action === 'fold') return 'Baseline, 0bb';
  const value = hand.ev[option.action];
  return value === undefined ? null : `${formatEv(value, 2)} vs folding`;
}

function tagText(option: SpotOption, verdict: Verdict): string {
  const picked = verdict.chosen === option.action;
  const top = verdict.mostPlayed === option.action;
  if (picked && top) return 'Your pick, most played';
  return picked ? 'Your pick' : top ? 'Most played' : '';
}

function ActionButton({ option, hand, verdict, showValue, onAnswer }: ButtonProps) {
  const pct = hand.shares[option.action] ?? 0;
  const done = verdict !== null;
  const value = done && showValue ? valueText(option, hand) : null;
  return (
    <button
      type="button"
      className="sd-act"
      data-action={option.action}
      data-done={done ? '' : undefined}
      data-picked={done && verdict.chosen === option.action ? '' : undefined}
      data-top={done && verdict.mostPlayed === option.action ? '' : undefined}
      aria-disabled={done ? 'true' : undefined}
      aria-keyshortcuts={option.key}
      onClick={() => onAnswer(option.action)}
    >
      <span className="sd-act-name">{option.name}</span>
      {done ? (
        <span className="sd-act-pct font-num">{Math.round(pct)}%</span>
      ) : (
        <kbd className="sd-act-key" aria-hidden="true">
          {option.key}
        </kbd>
      )}
      <span className="sd-act-size font-num">{option.size}</span>
      {done && (
        <>
          {value && <span className="sd-act-value font-num">{value}</span>}
          <span className="sd-act-meter" aria-hidden="true">
            <i style={{ width: `${pct}%` }} />
          </span>
          <span className="sd-act-tag">{tagText(option, verdict)}</span>
        </>
      )}
    </button>
  );
}

interface SpotQuestionProps {
  spot: DrillSpot;
  hand: SpotHand;
  verdict: Verdict | null;
  onAnswer: (action: SpotAction) => void;
  onNext: () => void;
  /** The group of answer buttons: focus lands here after a new hand, so the keyboard stays with the question. */
  groupRef: Ref<HTMLDivElement>;
  nextRef: Ref<HTMLButtonElement>;
}

/** The question line, the answer buttons, and after an answer the verdict with the button for the next hand. */
export function SpotQuestion({ spot, hand, verdict, onAnswer, onNext, groupRef, nextRef }: SpotQuestionProps) {
  const keys = spot.options.map((option) => `${option.key} for ${lower(option.name)}`).join(', ');
  const title = verdict ? verdictTitle(verdict, (action) => optionName(spot, action)) : '';
  return (
    <>
      <div className="sd-ask">
        <p className="sd-question" aria-live="polite">
          What do you do with <span className="sd-hand">{handWithKind(hand.hand)}</span>?
        </p>
        <span className="sd-situation font-num">{spot.situationLine}</span>
      </div>
      <div ref={groupRef} tabIndex={-1} role="group" aria-label="Your answer" className="sd-actions" data-count={spot.options.length}>
        {spot.options.map((option) => (
          <ActionButton
            key={option.action}
            option={option}
            hand={hand}
            verdict={verdict}
            showValue={spot.hasEv}
            onAnswer={(action) => !verdict && onAnswer(action)}
          />
        ))}
      </div>
      <div className="sd-feedback" role="status">
        {verdict ? (
          <>
            <div className="sd-verdict-text">
              <span className="sd-verdict" data-outcome={verdict.outcome}>
                {title}
              </span>
              <span className="sd-why">{whyLine(spot, hand, verdict)}</span>
            </div>
            <button ref={nextRef} type="button" className="sd-next focus-ring" onClick={onNext}>
              Next hand <span>(Space)</span>
            </button>
          </>
        ) : (
          <p className="sd-hint">
            Pick an action. Keys {keys} work too. The solver split{spot.hasEv ? ' and the value of each action' : ''} appear after you answer.
          </p>
        )}
      </div>
    </>
  );
}
