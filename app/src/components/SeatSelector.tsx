import type { CSSProperties } from 'react';
import type { Seat6Max } from '@schema/preflop.types';
import { BB_REASON, getSeatInfo, OPENING_SEATS } from '../lib/preflop';
import '../styles/learn.css';

interface SeatSelectorProps {
  seat: Seat6Max;
  onSelect: (seat: Seat6Max) => void;
}

/** Where each seat sits on the table graphic, as percentages of its box. */
const SEAT_POSITION: Record<Seat6Max, { x: number; y: number }> = {
  BTN: { x: 86, y: 72 },
  SB: { x: 50, y: 90 },
  BB: { x: 14, y: 72 },
  UTG: { x: 14, y: 28 },
  HJ: { x: 50, y: 10 },
  CO: { x: 86, y: 28 },
};

/** Table order, clockwise from the seat after the big blind, so the row of chips reads first to act first. */
const SEAT_ORDER: readonly Seat6Max[] = [...OPENING_SEATS, 'BB'];

function positionStyle(seat: Seat6Max): CSSProperties {
  const { x, y } = SEAT_POSITION[seat];
  return { '--learn-x': `${x}%`, '--learn-y': `${y}%` } as CSSProperties;
}

/**
 * Seat picker for the five opening seats. A row of chips on phones and a table graphic from
 * 640px up. The big blind is shown but cannot be chosen, and the reason is printed below.
 * Real radio inputs, so arrow keys move between seats.
 */
export function SeatSelector({ seat, onSelect }: SeatSelectorProps) {
  const info = getSeatInfo(seat);
  return (
    <section aria-label="Seat" className="min-w-0">
      <fieldset className="learn-seats">
        <legend className="mb-2 text-sm font-semibold text-[var(--ink-primary)]">
          Your seat
        </legend>
        <div className="learn-table-felt" aria-hidden="true">
          6 players, 100 big blinds
        </div>
        {SEAT_ORDER.map((option) => {
          const isBigBlind = option === 'BB';
          return (
            <label key={option} className="learn-seat" style={positionStyle(option)}>
              <input
                type="radio"
                name="learn-seat"
                value={option}
                checked={option === seat}
                disabled={isBigBlind}
                aria-label={getSeatInfo(option).label}
                onChange={() => onSelect(option)}
              />
              <span aria-hidden="true">{option}</span>
              {option === 'BTN' && (
                <span className="learn-dealer" aria-hidden="true">
                  D
                </span>
              )}
            </label>
          );
        })}
      </fieldset>
      <p className="mt-3 text-sm text-[var(--ink-muted)]">{BB_REASON}</p>
      <p className="mt-3 text-sm text-[var(--ink-primary)]" aria-live="polite">
        <strong className="font-semibold">{info.label}:</strong> {info.gloss}
      </p>
    </section>
  );
}
