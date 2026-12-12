import type { CSSProperties } from 'react';
import type { CardFace } from '../../lib/drill';
import { bb, type DrillSpot, type SpotSeat } from '../../lib/drill-spot';
import { PlayingCard } from '../drill/PlayingCard';

/** The seats sit on an ellipse a little wider than the felt is tall, the player's own at the bottom centre. */
const RADIUS_X = 45;
const RADIUS_Y = 52;
/** How far from its seat toward the middle of the felt a seat's chips sit. */
const CHIP_REACH = 0.42;
/** The player's own chips sit between the pot and the cards, in the middle of the felt. */
const HERO_CHIPS = { x: 50, y: 54 };

function pointOf(index: number, count: number, heroIndex: number, reach = 0) {
  const radians = ((90 + ((index - heroIndex) * 360) / count) * Math.PI) / 180;
  const x = 50 + RADIUS_X * Math.cos(radians);
  const y = 50 + RADIUS_Y * Math.sin(radians);
  return { x: x + (50 - x) * reach, y: y + (50 - y) * reach };
}

function styleAt(point: { x: number; y: number }): CSSProperties {
  return { left: `${point.x.toFixed(2)}%`, top: `${point.y.toFixed(2)}%` };
}

function seatName(seat: SpotSeat): string {
  return seat.state === 'hero' ? `${seat.seat} (you)` : seat.seat;
}

/**
 * The table as the player sees it: every seat with its stack and what it did, the chips in
 * front of each, the dealer button, the pot and the player's two cards. The picture is one
 * labelled image; the hand is announced by the question beside it.
 */
export function SpotTable({ spot, faces }: { spot: DrillSpot; faces: readonly [CardFace, CardFace] }) {
  const { seats, pot, summary } = spot.table;
  const heroIndex = seats.findIndex((seat) => seat.state === 'hero');
  return (
    <div className="sd-table" data-seats={seats.length}>
      <div className="sd-felt" aria-hidden="true" />
      <div className="sd-scene" role="img" aria-label={summary}>
        {seats.map((seat, index) => (
          <span
            key={seat.seat}
            className="sd-seat"
            data-state={seat.state}
            style={styleAt(pointOf(index, seats.length, heroIndex))}
            aria-hidden="true"
          >
            <b>{seatName(seat)}</b>
            <span className="font-num">{bb(seat.stack)}bb</span>
            <em>{seat.said}</em>
            {seat.dealer && <i className="sd-dealer">D</i>}
          </span>
        ))}
        {seats.map((seat, index) =>
          seat.chips ? (
            <span
              key={`${seat.seat}-chips`}
              className="sd-bet font-num"
              data-kind={seat.chips}
              data-dead={seat.state === 'folded' ? '' : undefined}
              style={styleAt(seat.state === 'hero' ? HERO_CHIPS : pointOf(index, seats.length, heroIndex, CHIP_REACH))}
              aria-hidden="true"
            >
              <i />
              {bb(seat.put)}bb
            </span>
          ) : null,
        )}
        <p className="sd-pot" aria-hidden="true">
          Pot
          <b className="font-num">{bb(pot)}bb</b>
        </p>
      </div>
      <div className="sd-cards">
        <PlayingCard face={faces[0]} />
        <PlayingCard face={faces[1]} />
      </div>
    </div>
  );
}
