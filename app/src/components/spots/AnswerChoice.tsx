import type { SpotOption } from '@schema/spots.types';
import { useId } from 'react';
import type { NamedOption } from '../../lib/spots';

interface AnswerChoiceProps {
  ask: string;
  options: readonly NamedOption[];
  /** Index of the chosen answer, or null. */
  chosen: number | null;
  onChoose: (index: number) => void;
  onConfirm: () => void;
}

/** "Keys: 1 to 3 pick an answer, F folds, R raises, Enter confirms." from the answers that exist. */
export function keyHint(options: readonly SpotOption[]): string {
  const parts = [`1 to ${options.length} pick an answer`];
  if (options.some((option) => option.type === 'fold')) parts.push('F picks fold');
  if (options.some((option) => option.type === 'raise')) parts.push('R picks raise');
  parts.push('Enter confirms');
  return `Keys: ${parts.join(', ')}.`;
}

/**
 * The question and its answers. Choosing an answer does not answer: the player confirms with
 * the button or with Enter, so a mis-tap can be fixed. The answers are radio buttons, so the
 * arrow keys move between them and a screen reader hears "2 of 3".
 */
export function AnswerChoice({ ask, options, chosen, onChoose, onConfirm }: AnswerChoiceProps) {
  const base = useId();
  return (
    <section aria-labelledby={`${base}-q`} className="spot-ask">
      <h2 id={`${base}-q`}>{ask}</h2>
      <div role="radiogroup" aria-labelledby={`${base}-q`} className="spot-options">
        {options.map((option, index) => (
          <label key={option.action} className="spot-option" data-chosen={chosen === index || undefined}>
            <input
              type="radio"
              name={`${base}-answer`}
              checked={chosen === index}
              onChange={() => onChoose(index)}
              aria-keyshortcuts={String(index + 1)}
            />
            <span className="spot-option-text">
              {option.name}
              {option.amount && <span className="spot-amount"> ({option.amount})</span>}
            </span>
            <kbd aria-hidden="true" className="keycap">
              {index + 1}
            </kbd>
          </label>
        ))}
      </div>
      <div className="spot-confirm">
        <button type="button" disabled={chosen === null} onClick={onConfirm} className="focus-ring btn-metal spot-confirm-btn">
          Show the answer
        </button>
        <p className="spot-keys">{keyHint(options)}</p>
      </div>
    </section>
  );
}
