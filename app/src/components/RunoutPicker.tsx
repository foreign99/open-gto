import { cardToDisplay } from '@schema/postflop-chunk';

const SUITS = [
  { suitIdx: 3, symbol: '♠', label: 'Spades', color: 'text-[#141C18]' },
  { suitIdx: 2, symbol: '♥', label: 'Hearts', color: 'text-[#B92B27]' },
  { suitIdx: 1, symbol: '♦', label: 'Diamonds', color: 'text-[#1D5BB5]' },
  { suitIdx: 0, symbol: '♣', label: 'Clubs', color: 'text-[#1E6F43]' },
] as const;

const RANKS_DESC = [
  { rankIdx: 12, label: 'A' },
  { rankIdx: 11, label: 'K' },
  { rankIdx: 10, label: 'Q' },
  { rankIdx: 9, label: 'J' },
  { rankIdx: 8, label: 'T' },
  { rankIdx: 7, label: '9' },
  { rankIdx: 6, label: '8' },
  { rankIdx: 5, label: '7' },
  { rankIdx: 4, label: '6' },
  { rankIdx: 3, label: '5' },
  { rankIdx: 2, label: '4' },
  { rankIdx: 1, label: '3' },
  { rankIdx: 0, label: '2' },
] as const;

interface RunoutPickerProps {
  title: string;
  subtitle: string;
  deadCards: number[];
  selectedCard: number | null;
  disabled?: boolean;
  onSelectCard: (card: number) => void;
}

export function RunoutPicker({
  title,
  subtitle,
  deadCards,
  selectedCard,
  disabled = false,
  onSelectCard,
}: RunoutPickerProps) {
  const deadSet = new Set(deadCards);

  return (
    <section
      aria-label={title}
      className="rounded-xl border border-[#D4DCD5] bg-white p-3.5 sm:p-4"
    >
      <div className="mb-2.5">
        <h2 className="text-sm font-bold text-[#141C18]">{title}</h2>
        <p className="mt-0.5 text-xs text-[#4A5A51]">{subtitle}</p>
      </div>

      <div className="space-y-1.5">
        {SUITS.map((suit) => (
          <div key={suit.label} className="grid grid-cols-13 gap-1">
            {RANKS_DESC.map((rank) => {
              const card = rank.rankIdx * 4 + suit.suitIdx;
              const isDead = deadSet.has(card);
              const isSelected = selectedCard === card;

              return (
                <button
                  key={card}
                  type="button"
                  disabled={disabled || isDead}
                  aria-label={`Select ${cardToDisplay(card)}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectCard(card)}
                  className={`focus-ring flex h-7 min-w-0 items-center justify-center rounded-md border font-mono-num text-[11px] font-semibold transition-colors ${
                    isSelected
                      ? 'border-[#174B38] bg-[#174B38] text-white'
                      : isDead
                        ? 'cursor-not-allowed border-[#EAEFEA] bg-[#F3F5F2] text-[#B5C0B9] line-through'
                        : `border-[#D4DCD5] bg-[#F8FAF8] hover:border-[#174B38] hover:bg-white ${suit.color}`
                  }`}
                >
                  <span>{rank.label}</span>
                  <span className="text-[10px]">{suit.symbol}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
