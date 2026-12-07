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
      className="min-w-0 overflow-hidden rounded-xl border border-[#D4DCD5] bg-white p-3.5 sm:p-4"
    >
      <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-[#141C18]">Your seat: {heroLabel}</h2>
          <p className="text-xs text-[#4A5A51]">{heroMeta.fullName}</p>
        </div>
        {format === '9max' && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-[#8DA8CE]/60 bg-[#EBF1FA] px-2 py-0.5 text-[11px] font-medium text-[#24416B]">
            <span className="h-2 w-2 rounded-full bg-[#3B5B8C]" aria-hidden="true" />
            Early 9-max seats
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
                  ? 'border-[#174B38] bg-[#174B38] text-white'
                  : isVillain
                    ? 'border-[#C43E1A] bg-[#FDEEE9] text-[#8E1C14]'
                    : meta.isEarly9Max
                      ? 'border-[#8DA8CE] bg-[#EBF1FA] text-[#24416B] hover:border-[#3B5B8C]'
                      : 'border-[#D4DCD5] bg-[#F3F5F2] text-[#141C18] hover:border-[#174B38]/60'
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

      {/* Desktop / Tablet: tactile baize poker table graphic */}
      <div className="relative mx-auto hidden aspect-[16/10] w-full max-w-[380px] select-none sm:block">
        <svg
          viewBox="0 0 380 236"
          aria-hidden="true"
          className="h-full w-full"
        >
          <rect
            x="24"
            y="24"
            width="332"
            height="188"
            rx="94"
            fill="#23302A"
          />
          <rect
            x="33"
            y="33"
            width="314"
            height="170"
            rx="85"
            fill="#174B38"
          />
          <rect
            x="47"
            y="47"
            width="286"
            height="142"
            rx="71"
            fill="none"
            stroke="rgba(243,245,242,0.22)"
            strokeWidth="1.5"
          />
          <text
            x="190"
            y="112"
            textAnchor="middle"
            fill="rgba(243,245,242,0.88)"
            fontSize="12"
            fontWeight="600"
          >
            {format === '6max' ? '6-Max' : '9-Max'} {gameType === 'cash' ? 'Cash' : 'MTT ChipEV'}
          </text>
          <text
            x="190"
            y="130"
            textAnchor="middle"
            fill="rgba(243,245,242,0.62)"
            fontSize="10.5"
            fontFamily="IBM Plex Mono, monospace"
          >
            {stackBb}bb{gameType === 'mtt' ? ' · 1bb BBA' : ' effective'}
          </text>
        </svg>

        <div role="radiogroup" aria-label="Choose your seat on the table" className="absolute inset-0">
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
                className={`focus-ring absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 px-2.5 py-1 text-xs font-bold shadow-xs transition-all ${
                  isHero
                    ? 'z-20 scale-105 border-[#141C18] bg-[#174B38] text-white ring-2 ring-white'
                    : isVillain
                      ? 'z-10 border-[#C43E1A] bg-[#FDEEE9] text-[#8E1C14]'
                      : meta.isEarly9Max
                        ? 'border-[#8DA8CE] bg-[#EBF1FA] text-[#24416B] hover:border-[#24416B]'
                        : 'border-[#D4DCD5] bg-white text-[#141C18] hover:border-[#174B38]'
                } disabled:cursor-not-allowed disabled:opacity-45`}
              >
                <span className="flex items-center gap-1 whitespace-nowrap">
                  <span>{seat}</span>
                  {isButton && (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#F3F5F2] text-[9px] font-bold text-[#141C18] ring-1 ring-[#D4DCD5]"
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

      <p className="mt-2.5 border-t border-[#EAEFEA] pt-2 text-center text-xs text-[#4A5A51]">
        <span className="font-semibold text-[#141C18]">6-max UTG = 9-max LJ</span>
        <span className="ml-1.5">
          — once UTG, UTG+1, and UTG+2 fold, seats line up directly.
        </span>
      </p>
    </section>
  );
}
