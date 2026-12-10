import { useId, useMemo, useState } from 'react';
import { flopCards } from '../../lib/library/flops';
import { flopMatchesFilter, groupFlops } from '../../lib/library/texture';
import { MiniCards } from './Cards';
import { flopWords } from './pickerCards';

interface SolvedListProps {
  flops: readonly string[];
  /** The solved flop on screen, marked in the list. */
  shown: string | null;
  /** Said under the heading, such as "Button raised, big blind called". */
  caption: string;
  onChoose: (flop: string) => void;
}

/** Every solved flop of the match-up as small cards, in a few texture groups, with a filter. */
export function SolvedList({ flops, shown, caption, onChoose }: SolvedListProps) {
  const filterId = useId();
  const [query, setQuery] = useState('');
  const groups = useMemo(() => groupFlops(flops), [flops]);
  const visible = useMemo(
    () =>
      groups
        .map((g) => ({ ...g, flops: g.flops.filter((f) => flopMatchesFilter(f, g.title, query)) }))
        .filter((g) => g.flops.length > 0),
    [groups, query],
  );
  const count = visible.reduce((n, g) => n + g.flops.length, 0);

  return (
    <section aria-label="Solved flops" className="flex flex-col gap-3">
      <div>
        <h3 className="eyebrow">Solved flops</h3>
        <p className="mt-1 text-[0.8125rem] text-[var(--ink-muted)]">{caption}</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={filterId} className="eyebrow">
          Filter
        </label>
        <input
          id={filterId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Like K9, or paired"
          autoComplete="off"
          spellCheck={false}
          className="explore-input focus-ring"
        />
      </div>
      <p role="status" className="text-xs text-[var(--ink-muted)]">
        {count === 0 ? 'No solved flop matches.' : `${count} of ${flops.length} solved flops`}
      </p>
      {visible.map((group) => (
        <div key={group.id}>
          <h4 className="solved-heading">{group.title}</h4>
          <ul className="solved-grid">
            {group.flops.map((flop) => {
              const cards = flopCards(flop).sort((a, b) => b - a);
              return (
                <li key={flop}>
                  <button
                    type="button"
                    className="solved-item focus-ring"
                    aria-label={flopWords(cards)}
                    aria-current={flop === shown ? 'true' : undefined}
                    onClick={() => onChoose(flop)}
                  >
                    <MiniCards cards={cards} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
