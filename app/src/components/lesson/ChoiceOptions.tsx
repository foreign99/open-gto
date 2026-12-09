import { Check, X } from 'lucide-react';
import { useEffect } from 'react';

export type OptionMark = 'right' | 'wrong';

interface ChoiceOptionsProps {
  options: readonly string[];
  /** Marks to show, by option index: the right option, or a wrong try. */
  marks: ReadonlyMap<number, OptionMark>;
  /** True once nothing more can be chosen. The options stay focusable so focus is never lost. */
  locked: boolean;
  onChoose: (index: number) => void;
}

const MARK_WORDS: Record<OptionMark, string> = { right: ', right answer', wrong: ', wrong' };

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

/** Number keys 1 to 9 choose the option with that number, as in the drill. */
function useNumberKeys(count: number, enabled: boolean, onChoose: (index: number) => void): void {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;
      const index = Number(event.key) - 1;
      if (Number.isInteger(index) && index >= 0 && index < count) onChoose(index);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [count, enabled, onChoose]);
}

/**
 * Answer buttons for a `choice`. They are plain buttons: Tab moves between them and Space or
 * Enter chooses, so moving focus never answers. A chosen option is marked with an icon and a
 * word, not colour alone. A locked option uses `aria-disabled`, not `disabled`, so the focused
 * button stays where it is when the answer lands.
 */
export function ChoiceOptions({ options, marks, locked, onChoose }: ChoiceOptionsProps) {
  useNumberKeys(options.length, !locked, onChoose);
  return (
    <div role="group" aria-label="Choose an answer" className="lesson-choices">
      {options.map((option, index) => {
        const mark = marks.get(index);
        const isLocked = locked || mark === 'wrong';
        return (
          <button
            key={option}
            type="button"
            className="lesson-choice focus-ring"
            data-mark={mark}
            aria-disabled={isLocked || undefined}
            aria-keyshortcuts={String(index + 1)}
            onClick={() => !isLocked && onChoose(index)}
          >
            <span className="keycap" aria-hidden="true">
              {index + 1}
            </span>
            <span className="lesson-choice-text">{option}</span>
            {mark === 'right' && <Check aria-hidden="true" strokeWidth={2} />}
            {mark === 'wrong' && <X aria-hidden="true" strokeWidth={2} />}
            {mark && <span className="sr-only">{MARK_WORDS[mark]}</span>}
          </button>
        );
      })}
    </div>
  );
}
