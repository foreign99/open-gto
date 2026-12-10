import { useEffect, useRef, useState } from 'react';
import { CardGrid } from './CardGrid';
import { FlopTextField } from './FlopTextField';
import { BUTTON_BASE } from './cardStyle';
import { cardParts, cardWords } from './pickerCards';
import { SolvedList } from './SolvedList';
import { useNarrow } from './useNarrow';

const SLOT_WORDS = ['First card', 'Second card', 'Third card'];

interface FlopSheetProps {
  /** The flop on screen, high to low: where the draft starts. */
  cards: readonly number[];
  /** A slot to open the card grid on, or null. */
  initialSlot: number | null;
  flopText: string;
  solved: readonly string[];
  shownFlop: string | null;
  caption: string;
  onApply: (cards: number[]) => void;
  onSolved: (flop: string) => void;
  onRandom: () => void;
  /** Registers the handler for Escape: closes the grid first, then lets the dialog close. */
  registerEscape: (handler: () => boolean) => void;
}

/**
 * The flop picker: three card slots with a 52-card grid, a typed flop, a random solved flop
 * and the list of solved flops. Changing cards edits a draft; Show this flop opens it.
 */
export function FlopSheet({
  cards,
  initialSlot,
  flopText,
  solved,
  shownFlop,
  caption,
  onApply,
  onSolved,
  onRandom,
  registerEscape,
}: FlopSheetProps) {
  const [draft, setDraft] = useState<number[]>([...cards]);
  const [slot, setSlot] = useState<number | null>(initialSlot);
  const slotButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const narrow = useNarrow();

  const closeGrid = () => {
    const was = slot;
    setSlot(null);
    if (was !== null) requestAnimationFrame(() => slotButtons.current[was]?.focus());
  };
  useEffect(() => {
    registerEscape(() => {
      if (slot === null) return false;
      closeGrid();
      return true;
    });
  });

  const pick = (card: number) => {
    if (slot === null) return;
    const next = [...draft];
    next[slot] = card;
    setDraft(next);
    closeGrid();
  };

  const used = new Set(draft.filter((_, i) => i !== slot));

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Flop cards" className="flex flex-col gap-3">
        <h3 className="eyebrow">Your flop</h3>
        <div className="flex flex-wrap items-center gap-2">
          {draft.map((card, i) => {
            const { rank, symbol, suit } = cardParts(card);
            return (
              <button
                key={i}
                ref={(el) => {
                  slotButtons.current[i] = el;
                }}
                type="button"
                className="pick-slot focus-ring"
                data-suit={suit}
                aria-expanded={slot === i}
                aria-label={`${SLOT_WORDS[i]}: ${cardWords(card).toLowerCase()}. Change it`}
                onClick={() => (slot === i ? closeGrid() : setSlot(i))}
              >
                <span aria-hidden="true">{rank}</span>
                <span aria-hidden="true">{symbol}</span>
              </button>
            );
          })}
          <button type="button" className={BUTTON_BASE.replace('btn-quiet', 'btn-metal')} onClick={() => onApply(draft)}>
            Show this flop
          </button>
        </div>
        {slot !== null && (
          <CardGrid
            key={`${slot}-${narrow}`}
            used={used}
            current={draft[slot]}
            narrow={narrow}
            label={`Choose the ${SLOT_WORDS[slot].toLowerCase()}`}
            onPick={pick}
          />
        )}
      </section>

      <FlopTextField value={flopText} onSubmit={onApply} />

      <div>
        <button type="button" className={BUTTON_BASE} onClick={onRandom}>
          Random solved flop
        </button>
      </div>

      <SolvedList flops={solved} shown={shownFlop} caption={caption} onChoose={onSolved} />
    </div>
  );
}
