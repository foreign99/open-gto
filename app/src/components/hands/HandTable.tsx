import type { CSSProperties } from 'react';
import { faceOf } from '../../lib/hand-builder/cards';
import { PlayingCard } from '../drill/PlayingCard';
import { seatPoint } from '../table/seat-geometry';
import '../../styles/table.css';
import '../../styles/hands.css';

export interface TableSeat {
  seat: number;
  /** Position name on the pod: "BTN". */
  name: string;
  /** Spoken name: "Button". */
  long: string;
  /** Chips behind, as text, or null. */
  stack: string | null;
  /** Chips in front on this street, as text, or null. */
  bet: string | null;
  status: 'live' | 'folded' | 'all-in';
  acting: boolean;
  hero: boolean;
  dealer: boolean;
  winner?: boolean;
}

interface HandTableProps {
  /** Seat numbers in order of action, the big blind last. */
  order: readonly number[];
  seats: Readonly<Record<number, TableSeat>>;
  heroSeat: number;
  /** The pot as text: "Pot 5.5 BB". */
  pot: string;
  board: readonly string[];
  heroCards: readonly string[];
  /** Seats that can be tapped to skip the action to them. */
  skippable?: ReadonlySet<number>;
  onSkip?: (seat: number) => void;
  /** The table in words, for a screen reader. */
  label: string;
}

function spoken(seat: TableSeat): string {
  const parts = [seat.long];
  if (seat.hero) parts.push('you');
  if (seat.status === 'folded') parts.push('folded');
  else {
    if (seat.stack !== null) parts.push(`${seat.stack} big blinds behind`);
    if (seat.status === 'all-in') parts.push('all-in');
    if (seat.bet) parts.push(`${seat.bet} in front`);
  }
  if (seat.acting) parts.push('to act');
  if (seat.winner) parts.push('won the pot');
  return parts.join(', ');
}

/** Where a chip pile sits: part of the way from the seat to the middle of the felt. */
function betStyle(index: number, count: number, bottom: number): CSSProperties {
  const { x, y } = seatPoint(index, count, bottom);
  return { left: `${(50 + (x - 50) * 0.58).toFixed(2)}%`, top: `${(50 + (y - 50) * 0.58).toFixed(2)}%` };
}

/**
 * The table during entry and replay: every seat with its stack and its bet on this street,
 * the pot and the board on the felt, the hero's cards at the bottom. Seats that can be
 * skipped to are buttons; the rest are plain. A screen reader gets the same facts as text.
 */
export function HandTable({ order, seats, heroSeat, pot, board, heroCards, skippable, onSkip, label }: HandTableProps) {
  const count = order.length;
  const bottom = Math.max(0, order.indexOf(heroSeat));
  return (
    <div className="seat-table-wrap table-scene hand-table">
      <div className="seat-table" data-seats={count} role="group" aria-label={label}>
        <div className="seat-table-felt">
          <span className="hand-pot font-num">{pot}</span>
          <div className="hand-board" aria-label={board.length ? 'Board' : undefined} role={board.length ? 'group' : undefined}>
            {board.map((card) => (
              <PlayingCard key={card} face={faceOf(card)} />
            ))}
          </div>
        </div>
        {order.map((seatNumber, index) => {
          const seat = seats[seatNumber];
          if (!seat) return null;
          const { x, y } = seatPoint(index, count, bottom);
          const style = { '--seat-x': `${x.toFixed(2)}%`, '--seat-y': `${y.toFixed(2)}%` } as CSSProperties;
          const state = seat.hero ? 'hero' : seat.status === 'folded' ? 'folded' : 'to-act';
          const content = (
            <>
              <span className="seat-table-name" aria-hidden="true">
                {seat.name}
              </span>
              {seat.dealer && (
                <span className="seat-table-dealer" aria-hidden="true">
                  D
                </span>
              )}
              {seat.stack !== null && seat.status !== 'folded' && (
                <span className="hand-seat-stack font-num" aria-hidden="true">
                  {seat.status === 'all-in' ? 'All-in' : seat.stack}
                </span>
              )}
            </>
          );
          const common = {
            className: 'seat-table-seat hand-seat',
            style,
            'data-state': state,
            'data-acting': seat.acting || undefined,
            'data-all-in': seat.status === 'all-in' || undefined,
            'data-winner': seat.winner || undefined,
          };
          return skippable?.has(seatNumber) ? (
            <button
              key={seatNumber}
              type="button"
              {...common}
              aria-label={`${seat.long}: skip the action to this seat`}
              onClick={() => onSkip?.(seatNumber)}
            >
              {content}
            </button>
          ) : (
            <span key={seatNumber} {...common} role="img" aria-label={spoken(seat)}>
              {content}
            </span>
          );
        })}
        {order.map((seatNumber, index) => {
          const seat = seats[seatNumber];
          return seat?.bet ? (
            <span key={`bet-${seatNumber}`} className="hand-bet font-num" style={betStyle(index, count, bottom)} aria-hidden="true">
              {seat.bet}
            </span>
          ) : null;
        })}
      </div>
      {heroCards.length === 2 && (
        <div className="table-scene-hand hand-table-hero">
          <div role="group" aria-label="Your cards" className="flex justify-center gap-3">
            {heroCards.map((card) => (
              <PlayingCard key={card} face={faceOf(card)} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
