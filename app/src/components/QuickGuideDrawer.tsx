import { BookOpen, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

interface QuickGuideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

const COLOR_RAMP = [
  { label: 'Fold', bg: '#DDE3EC', ink: '#334155' },
  { label: 'Check / Call', bg: '#0E7C66', ink: '#FFFFFF' },
  { label: 'Bet 33% (Small)', bg: '#F4A261', ink: '#261405' },
  { label: 'Bet 50–66%', bg: '#D8573B', ink: '#FFFFFF' },
  { label: 'Bet 75% / 3-Bet', bg: '#C83E37', ink: '#FFFFFF' },
  { label: 'Overbet / All-In', bg: '#7F1D3A', ink: '#FFFFFF' },
] as const;

const MINI_GRID = [
  { hand: 'AA', sub: 'Pair (6)', bg: '#0E7C66', ink: '#FFFFFF', isPair: true },
  { hand: 'AKs', sub: 'Suited (4)', bg: '#D8573B', ink: '#FFFFFF', isPair: false },
  { hand: 'AQs', sub: 'Suited (4)', bg: '#D8573B', ink: '#FFFFFF', isPair: false },
  { hand: 'AJs', sub: 'Suited (4)', bg: '#F4A261', ink: '#261405', isPair: false },
  { hand: 'AKo', sub: 'Offsuit (12)', bg: '#DDE3EC', ink: '#334155', isPair: false },
  { hand: 'KK', sub: 'Pair (6)', bg: '#0E7C66', ink: '#FFFFFF', isPair: true },
  { hand: 'KQs', sub: 'Suited', bg: '#F4A261', ink: '#261405', isPair: false },
  { hand: 'KJs', sub: 'Suited', bg: '#F4A261', ink: '#261405', isPair: false },
] as const;

const SEAT_STRIP = [
  { label: 'UTG', tier: 'early' },
  { label: 'UTG+1', tier: 'early' },
  { label: 'UTG+2', tier: 'early' },
  { label: 'LJ = 6m UTG', tier: 'bridge' },
  { label: 'HJ', tier: 'shared' },
  { label: 'CO', tier: 'shared' },
  { label: 'BTN', tier: 'shared' },
  { label: 'SB', tier: 'shared' },
  { label: 'BB', tier: 'shared' },
] as const;

export function QuickGuideDrawer({ isOpen, onClose }: QuickGuideDrawerProps) {
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="presentation"
      onClick={onClose}
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/45 backdrop-blur-[1px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-guide-title"
        onClick={(event) => event.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col bg-white text-[#0F172A] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#D5DEE9] px-5 py-4">
          <div className="flex items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]"
            >
              <BookOpen className="h-4 w-4" />
            </span>
            <div>
              <h2 id="quick-guide-title" className="text-base font-bold tracking-tight">
                2-Minute Quick Guide
              </h2>
              <p className="mt-0.5 text-xs text-[#475569]">
                Read any Open GTO chart cleanly without prior solver experience.
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Quick Guide"
            className="focus-ring inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#D5DEE9] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#475569] hover:border-[#1D4ED8] hover:text-[#0F172A]"
          >
            <span>Close</span>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 text-xs">
          {/* 1. 13x13 grid orientation */}
          <section className="rounded-xl border border-[#D5DEE9] bg-[#F8FAFC] p-4">
            <h3 className="text-sm font-bold text-[#0F172A]">1. How to read the 13×13 grid</h3>
            <p className="mt-1 leading-relaxed text-[#475569]">
              All 169 starting hand classes sit in one predictable map:
            </p>
            <div className="mt-3 rounded-lg bg-[#1B2432] p-1.5">
              <div className="grid grid-cols-4 gap-1 text-center font-mono-num">
                {MINI_GRID.map((cell) => (
                  <div
                    key={cell.hand}
                    style={{ backgroundColor: cell.bg, color: cell.ink }}
                    className={`relative rounded-[4px] py-2 font-bold ${
                      cell.isPair ? 'diag-mark' : ''
                    }`}
                  >
                    <div className="text-[13px] leading-none">{cell.hand}</div>
                    <div className="mt-1 font-sans text-[10px] font-medium opacity-90">
                      {cell.sub}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-2.5 leading-relaxed text-[#475569]">
              <strong className="text-[#0F172A]">Diagonal (corner tick) = Pocket Pairs</strong> ·{' '}
              <strong className="text-[#0F172A]">Top-Right = Suited (s)</strong> ·{' '}
              <strong className="text-[#0F172A]">Bottom-Left = Offsuit (o)</strong>.
            </p>
          </section>

          {/* 2. Single-hue action ramp */}
          <section className="rounded-xl border border-[#D5DEE9] bg-[#F8FAFC] p-4">
            <h3 className="text-sm font-bold text-[#0F172A]">
              2. Color ramp (&ldquo;Darker = Bigger&rdquo;)
            </h3>
            <p className="mt-1 leading-relaxed text-[#475569]">
              Cool teal is passive (check/call); warm apricot-to-plum shows increasing aggression:
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2 font-semibold sm:grid-cols-3">
              {COLOR_RAMP.map((item) => (
                <div
                  key={item.label}
                  style={{ backgroundColor: item.bg, color: item.ink }}
                  className="rounded-lg px-2.5 py-2 text-center"
                >
                  {item.label}
                </div>
              ))}
            </div>
          </section>

          {/* 3. Mixed frequencies */}
          <section className="rounded-xl border border-[#D5DEE9] bg-[#F8FAFC] p-4">
            <h3 className="text-sm font-bold text-[#0F172A]">
              3. What mixed cells &amp; corner dots mean
            </h3>
            <p className="mt-1.5 leading-relaxed text-[#475569]">
              When a cell splits two colors in Detailed View — or shows a small corner dot in
              Simplified View — both actions earn nearly identical expected value.{' '}
              <strong className="text-[#0F172A]">
                You never need a randomizer at the table:
              </strong>{' '}
              play the primary color consistently until you want deeper nuance.
            </p>
          </section>

          {/* 4. Seat mapping */}
          <section className="rounded-xl border border-[#D5DEE9] bg-[#F8FAFC] p-4">
            <h3 className="text-sm font-bold text-[#0F172A]">4. 6-Max vs 9-Max seat mapping</h3>
            <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono-num text-[11px] font-semibold">
              {SEAT_STRIP.map((seat) => (
                <span
                  key={seat.label}
                  className={
                    seat.tier === 'early'
                      ? 'rounded-md border border-[#93C5FD] bg-[#EFF6FF] px-2 py-1 text-[#1E40AF]'
                      : seat.tier === 'bridge'
                        ? 'rounded-md bg-[#1D4ED8] px-2 py-1 text-white'
                        : 'rounded-md border border-[#D5DEE9] bg-white px-2 py-1 text-[#0F172A]'
                  }
                >
                  {seat.label}
                </span>
              ))}
            </div>
            <p className="mt-2 leading-relaxed text-[#475569]">
              Blue-tinted early seats exist only in 9-max. Once they fold, the remaining 6 seats
              align one-for-one with a 6-max table.
            </p>
          </section>

          {/* 5. 10-minute routine + Glossary */}
          <section className="rounded-xl border border-[#D5DEE9] bg-[#F8FAFC] p-4">
            <h3 className="text-sm font-bold text-[#0F172A]">
              5. Beginner routine &amp; plain-English glossary
            </h3>
            <ol className="mt-1.5 list-decimal space-y-1 pl-4 leading-relaxed text-[#475569]">
              <li>
                Start on <strong className="text-[#0F172A]">Preflop Opens</strong> in Simplified
                View to learn rough seat boundaries.
              </li>
              <li>
                Open <strong className="text-[#0F172A]">Postflop → Hand groups</strong> first so you
                see how Top Pair, Draws, and Air behave before zooming into the 13×13 grid.
              </li>
              <li>
                Deal Turn and River cards to watch board texture shift frequencies in real time.
              </li>
            </ol>

            <dl className="mt-3 space-y-1.5 border-t border-[#E6EDF5] pt-3 leading-relaxed text-[#475569]">
              <div>
                <dt className="inline font-bold text-[#0F172A]">SRP / 3BP: </dt>
                <dd className="inline">
                  Single Raised Pot (one preflop raise) vs 3-Bet Pot (a preflop re-raise).
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0F172A]">OOP / IP: </dt>
                <dd className="inline">
                  Out of Position (acts first postflop) vs In Position (acts last).
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0F172A]">BBA: </dt>
                <dd className="inline">
                  Big Blind Ante — the BB posts 1 extra blind for the whole table in tournaments.
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-[#0F172A]">ChipEV vs ICM: </dt>
                <dd className="inline">
                  ChipEV maximizes chips (early/mid MTT). ICM adjusts for payout jumps near bubbles
                  or final tables and is not modeled here.
                </dd>
              </div>
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}
