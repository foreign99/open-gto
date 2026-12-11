export interface SeatPoint {
  /** Percentages of the table box, measured from its top-left corner. */
  x: number;
  y: number;
}

const RADIUS_X = 43;
const RADIUS_Y = 40;
const BOTTOM_CENTRE_DEG = 90;

/**
 * Where a seat sits around the table. `index` counts in order of action with the blinds last,
 * so the small blind is always second from the end. Play runs clockwise. The seat at
 * `bottomIndex` sits at the bottom centre: by default the small blind, which puts the button
 * at the bottom right for any table size. A drill passes the player's own seat instead, so
 * the player always looks at the table from their own chair.
 */
export function seatPoint(index: number, seatCount: number, bottomIndex: number = seatCount - 2): SeatPoint {
  const degrees = BOTTOM_CENTRE_DEG + ((index - bottomIndex) * 360) / seatCount;
  const radians = (degrees * Math.PI) / 180;
  return {
    x: 50 + RADIUS_X * Math.cos(radians),
    y: 50 + RADIUS_Y * Math.sin(radians),
  };
}

export type SeatState = 'folded' | 'hero' | 'to-act';

/** In an opening spot everyone before the hero has folded and everyone after is still to act. */
export function seatStateFor(index: number, heroIndex: number): SeatState {
  if (index === heroIndex) return 'hero';
  return index < heroIndex ? 'folded' : 'to-act';
}
