
const SUITS = [
  { suitIdx: 3, symbol: '♠', label: 'Spades', color: 'text-[var(--suit-spade)]' },
  { suitIdx: 2, symbol: '♥', label: 'Hearts', color: 'text-[var(--suit-heart)]' },
  { suitIdx: 1, symbol: '♦', label: 'Diamonds', color: 'text-[var(--suit-diamond)]' },
  { suitIdx: 0, symbol: '♣', label: 'Clubs', color: 'text-[var(--suit-club)]' },
] as const;

const RANKS_DESC = [
  { rankIdx: 12, label: 'A', name: 'Ace' },
  { rankIdx: 11, label: 'K', name: 'King' },
  { rankIdx: 10, label: 'Q', name: 'Queen' },
  { rankIdx: 9, label: 'J', name: 'Jack' },
  { rankIdx: 8, label: 'T', name: 'Ten' },
  { rankIdx: 7, label: '9', name: 'Nine' },
  { rankIdx: 6, label: '8', name: 'Eight' },
  { rankIdx: 5, label: '7', name: 'Seven' },
  { rankIdx: 4, label: '6', name: 'Six' },
  { rankIdx: 3, label: '5', name: 'Five' },
  { rankIdx: 2, label: '4', name: 'Four' },
  { rankIdx: 1, label: '3', name: 'Three' },
  { rankIdx: 0, label: '2', name: 'Two' },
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
    <section aria-label={title} className="panel px-2.5 py-4 sm:p-5">
      <div className="mb-3.5 px-1 sm:px-0">
        <h2 className="eyebrow">{title}</h2>
        <p className="mt-1 text-[0.8125rem] text-[var(--ink-muted)]">{subtitle}</p>
      </div>

      <div className="space-y-1 sm:space-y-1.5">
        {SUITS.map((suit) => (
          <div key={suit.label} className="grid grid-cols-13 gap-0.5 sm:gap-1.5">
            {RANKS_DESC.map((rank) => {
              const card = rank.rankIdx * 4 + suit.suitIdx;
              const isDead = deadSet.has(card);
              const isSelected = selectedCard === card;

              return (
                <button
                  key={card}
                  type="button"
                  disabled={disabled || isDead}
                  aria-label={`${rank.name} of ${suit.label.toLowerCase()}${isDead ? ', already on the board' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => onSelectCard(card)}
                  className={`runout-cell focus-ring font-num flex h-10 min-w-0 items-center justify-center rounded-md text-xs font-semibold sm:h-11 sm:rounded-lg sm:text-[0.8125rem] ${
                    isSelected
                      ? ''
                      : isDead
                        ? 'cursor-not-allowed text-[var(--ink-faint)] line-through'
                        : suit.color
                  }`}
                >
                  <span>{rank.label}</span>
                  <span>{suit.symbol}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </section>
  );
}
