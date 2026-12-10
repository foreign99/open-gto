import { useId, useState, type FormEvent } from 'react';
import { parseFlopInput } from '../../lib/library/flops';
import { BUTTON_BASE } from './cardStyle';

interface FlopTextFieldProps {
  /** The flop as last opened, for the field's starting text. */
  value: string;
  onSubmit: (cards: number[]) => void;
  className?: string;
}

/** Fast entry for people who know the cards: "Ks9d3h" or "K♠ 9♦ 3♥", then Enter. */
export function FlopTextField({ value, onSubmit, className }: FlopTextFieldProps) {
  const inputId = useId();
  const hintId = useId();
  const [text, setText] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [lastValue, setLastValue] = useState(value);
  if (value !== lastValue) {
    setLastValue(value);
    setText(value);
    setError(null);
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseFlopInput(text);
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    setError(null);
    onSubmit(parsed.cards);
  };

  return (
    <form onSubmit={submit} className={className} noValidate>
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor={inputId} className="eyebrow">
            Type a flop
          </label>
          <input
            id={inputId}
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            aria-describedby={hintId}
            aria-invalid={error !== null}
            autoComplete="off"
            spellCheck={false}
            className="explore-input focus-ring font-num"
          />
        </div>
        <button type="submit" className={BUTTON_BASE}>
          Show
        </button>
      </div>
      <p id={hintId} className="mt-1.5 text-xs text-[var(--ink-muted)]">
        Like Ks9d3h.
      </p>
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-[var(--ink-primary)]">
          {error}
        </p>
      )}
    </form>
  );
}
