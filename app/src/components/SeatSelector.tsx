import {
  getSeatsForFormat,
  type GameType,
  type Seat,
  type Situation,
  type StackDepthBb,
  type TableFormat,
} from '@schema/preflop.types';
import { getSeatDisplayLabel, getSeatMetadata } from '../lib/preflop';

interface SeatSelectorProps {
  gameType: GameType;
  stackBb: StackDepthBb;
  format: TableFormat;
  heroSeat: Seat;
  villainSeat: Seat | null;
  situation: Situation;
  validHeroSeats: Seat[];
  onSelectHero: (seat: Seat) => void;
}

interface SeatCoord {
  x: number;
  y: number;
}

const COORDS_6MAX: Record<string, SeatCoord> = {
  BTN: { x: 84, y: 72 },
  SB: { x: 50, y: 89 },
  BB: { x: 16, y: 72 },
  UTG: { x: 16, y: 28 },
  HJ: { x: 50, y: 11 },
  CO: { x: 84, y: 28 },
};

const COORDS_9MAX: Record<string, SeatCoord> = {
  BTN: { x: 82, y: 78 },
  SB: { x: 58, y: 90 },
  BB: { x: 32, y: 87 },
  UTG: { x: 11, y: 66 },
  'UTG+1': { x: 11, y: 34 },
  'UTG+2': { x: 27, y: 14 },
  LJ: { x: 50, y: 10 },
  HJ: { x: 73, y: 14 },
  CO: { x: 89, y: 42 },
};

export function SeatSelector({
  gameType,
  stackBb,
  format,
  heroSeat,
  villainSeat,
  situation,
  validHeroSeats,
  onSelectHero,
}: SeatSelectorProps) {
  const seats = getSeatsForFormat(format);
  const coords = format === '6max' ? COORDS_6MAX : COORDS_9MAX;
  const heroLabel = getSeatDisplayLabel(heroSeat, format);
  const heroMeta = getSeatMetadata(heroSeat, format);
  const isSeatSelectable = (seat: Seat) => validHeroSeats.includes(seat);

  return (
    <section
      aria-label="Seat selector"
      className="min-w-0 overflow-hidden rounded-xl border border-[#D5DEE9] bg-white p-3.5"
    >
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#0F172A]">Your seat: {heroLabel}</h2>
          <p className="text-xs text-[#475569]">{heroMeta.fullName}</p>
        </div>
        {format === '9max' && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#93C5FD] bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-medium text-[#1E40AF]">
            <span className="h-2 w-2 rounded-full bg-[#1D4ED8]" aria-hidden="true" />
            Early 9-max
          </span>
        )}
      </div>

      {/* Mobile: full-width horizontal scrolling seat chip row */}
      <div
        role="radiogroup"
        aria-label="Choose your seat"
        className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1 sm:hidden"
      >
        {seats.map((seat) => {
          const meta = getSeatMetadata(seat, format);
          const isHero = seat === heroSeat;
          const isVillain = situation !== 'open' && seat === villainSeat;
          const selectable = isSeatSelectable(seat);

          return (
            <button
              key={seat}
              type="button"
              role="radio"
              aria-checked={isHero}
              aria-label={getSeatDisplayLabel(seat, format)}
              disabled={!selectable}
              onClick={() => onSelectHero(seat)}
              className={`focus-ring shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isHero
                  ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                  : isVillain
                    ? 'border-[#C83E37] bg-[#FEF2F2] text-[#991B1B]'
                    : meta.isEarly9Max
                      ? 'border-[#93C5FD] bg-[#EFF6FF] text-[#1E40AF]'
                      : 'border-[#D5DEE9] bg-[#F1F5F9] text-[#0F172A]'
              } disabled:cursor-not-allowed disabled:opacity-45`}
            >
              <span>{seat}</span>
              {seat === 'LJ' && format === '9max' && (
                <span className="ml-1 opacity-80">(6m UTG)</span>
              )}
              {isVillain && <span className="ml-1 text-[10px]">vs</span>}
            </button>
          );
        })}
      </div>

      {/* Desktop / Tablet: tactile deep teal-baize & slate table graphic */}
      <div className="relative mx-auto hidden aspect-[16/10] w-full max-w-[340px] select-none sm:block">
        <svg viewBox="0 0 380 236" aria-hidden="true" className="h-full w-full">
          <rect x="24" y="24" width="332" height="188" rx="94" fill="#1B2432" />
          <rect x="33" y="33" width="314" height="170" rx="85" fill="#0F5C4D" />
          <rect
            x="47"
            y="47"
            width="286"
            height="142"
            rx="71"
            fill="none"
            stroke="rgba(244,246,250,0.22)"
            strokeWidth="1.5"
          />
          <text
            x="190"
            y="112"
            textAnchor="middle"
            fill="rgba(244,246,250,0.92)"
            fontSize="12"
            fontWeight="600"
          >
            {format === '6max' ? '6-Max' : '9-Max'} {gameType === 'cash' ? 'Cash' : 'MTT ChipEV'}
          </text>
          <text
            x="190"
            y="130"
            textAnchor="middle"
            fill="rgba(244,246,250,0.68)"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {stackBb}bb{gameType === 'mtt' ? ' · 1bb BBA' : ' effective'}
          </text>
        </svg>

        <div
          role="radiogroup"
          aria-label="Choose your seat on the table"
          className="absolute inset-0"
        >
          {seats.map((seat) => {
            const coord = coords[seat];
            const meta = getSeatMetadata(seat, format);
            const isHero = seat === heroSeat;
            const isVillain = situation !== 'open' && seat === villainSeat;
            const selectable = isSeatSelectable(seat);
            const isButton = seat === 'BTN';

            return (
              <button
                key={seat}
                type="button"
                role="radio"
                aria-checked={isHero}
                aria-label={`${getSeatDisplayLabel(seat, format)} — ${meta.fullName}${isVillain ? ' (Villain)' : ''}`}
                disabled={!selectable}
                onClick={() => onSelectHero(seat)}
                style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
                className={`focus-ring absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 px-2 py-0.5 text-[11px] font-bold shadow-xs transition-all ${
                  isHero
                    ? 'z-20 scale-105 border-[#0F172A] bg-[#1D4ED8] text-white ring-2 ring-white'
                    : isVillain
                      ? 'z-10 border-[#C83E37] bg-[#FEF2F2] text-[#991B1B]'
                      : meta.isEarly9Max
                        ? 'border-[#93C5FD] bg-[#EFF6FF] text-[#1E40AF] hover:border-[#1D4ED8]'
                        : 'border-[#D5DEE9] bg-white text-[#0F172A] hover:border-[#1D4ED8]'
                } disabled:cursor-not-allowed disabled:opacity-45`}
              >
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <span>{seat}</span>
                  {isButton && (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#F1F5F9] text-[9px] font-bold text-[#0F172A] ring-1 ring-[#D5DEE9]"
                    >
                      D
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <p className="mt-2 border-t border-[#E6EDF5] pt-2 text-center text-[11px] text-[#475569]">
        <span className="font-semibold text-[#0F172A]">6-max UTG = 9-max LJ</span>
        <span className="ml-1">— once UTG, UTG+1, and UTG+2 fold, seats align.</span>
      </p>
    </section>
  );
}
