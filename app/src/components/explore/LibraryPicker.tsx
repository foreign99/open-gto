import { useId, useState, type FormEvent } from 'react';
import { parseFlopInput } from '../../lib/library/flops';
import { seatTitle } from '../../lib/postflop';
import { BUTTON_BASE } from './cardStyle';

interface LibraryPickerProps {
  matchups: string[];
  matchup: string;
  onMatchup: (id: string) => void;
  /** The flop as last opened, for the field's starting text. */
  flopText: string;
  onFlop: (cards: number[], text: string) => void;
  /** Shown under the field: which flop is on screen when it is not the one typed. */
  notice: string | null;
}

/**
 * A minimal spot picker for the solved library: who raised, and a flop typed as text.
 * The screen builder replaces it with the full match-up and card picker.
 */
export function LibraryPicker({ matchups, matchup, onMatchup, flopText, onFlop, notice }: LibraryPickerProps) {
  const inputId = useId();
  const hintId = useId();
  const [text, setText] = useState(flopText);
  const [error, setError] = useState<string | null>(null);
  const [lastOpened, setLastOpened] = useState(flopText);
  if (flopText !== lastOpened) {
    setLastOpened(flopText);
    setText(flopText);
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseFlopInput(text);
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    setError(null);
    onFlop(parsed.cards, text.trim());
  };

  return (
    <section aria-label="Choose a spot" className="explore-group">
      <h2 className="eyebrow">Who raised</h2>
      <div role="group" aria-label="Who raised" className="explore-segments explore-segments-wrap mt-2.5">
        {matchups.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === matchup}
            onClick={() => onMatchup(id)}
            className="explore-segment focus-ring"
          >
            {seatTitle(id.split('-vs-')[0])}
          </button>
        ))}
      </div>
      <p className="mt-2 text-[0.8125rem] text-[var(--ink-muted)]">The big blind called.</p>

      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2" noValidate>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <label htmlFor={inputId} className="eyebrow">
            Flop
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
      </form>
      <p id={hintId} className="mt-1.5 text-xs text-[var(--ink-muted)]">
        Three cards, like Ks9d3h or K♠ 9♦ 3♥.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm text-[var(--ink-primary)]">
          {error}
        </p>
      )}
      {/* Always mounted, so a screen reader hears the notice when it appears. */}
      <p role="status" className={notice ? 'mt-2 text-sm text-[var(--ink-primary)]' : 'sr-only'}>
        {notice ?? ''}
      </p>
    </section>
  );
}
