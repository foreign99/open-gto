import '../styles/explore.css';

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
    <section
      aria-label={title}
      className="-mx-2 border-y border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-3.5 sm:mx-0 sm:rounded-xl sm:border sm:p-4"
    >
      <div className="mb-2.5 px-1 sm:px-0">
        <h2 className="text-sm font-bold text-[var(--ink-primary)]">{title}</h2>
        <p className="mt-0.5 text-xs text-[var(--ink-muted)]">{subtitle}</p>
      </div>

      <div className="space-y-1.5">
        {SUITS.map((suit) => (
          <div key={suit.label} className="grid grid-cols-13 gap-px sm:gap-1">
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
                  className={`runout-cell focus-ring flex h-10 min-w-0 items-center justify-center rounded-md border font-mono-num text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-[var(--brand-ink)]'
                      : isDead
                        ? 'cursor-not-allowed border-[var(--border-hairline)] bg-[var(--bg-canvas)] text-[var(--ink-faint)] line-through'
                        : `border-[var(--border-strong)] bg-[var(--bg-subtle)] hover:bg-[var(--bg-raised)] ${suit.color}`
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
