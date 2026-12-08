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
 * so the small blind is always second from the end. The small blind sits at the bottom centre
 * and play runs clockwise, which puts the button at the bottom right for any table size.
 */
export function seatPoint(index: number, seatCount: number): SeatPoint {
  const smallBlindIndex = seatCount - 2;
  const degrees = BOTTOM_CENTRE_DEG + ((index - smallBlindIndex) * 360) / seatCount;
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
