import type { Seat, TableFormat } from '@schema/preflop.types';
import { playersToAct, type AnyOpeningSeat } from '../../lib/drill';

interface SeatInfo {
  name: string;
  gloss: string;
}

export const SEAT_INFO: Record<AnyOpeningSeat, SeatInfo> = {
  UTG: { name: 'Under the gun', gloss: 'the first seat to act' },
  'UTG+1': { name: 'Under the gun plus one', gloss: 'the second seat to act' },
  'UTG+2': { name: 'Under the gun plus two', gloss: 'the third seat to act' },
  LJ: { name: 'Lojack', gloss: 'one seat before the hijack' },
  HJ: { name: 'Hijack', gloss: 'two seats before the button' },
  CO: { name: 'Cutoff', gloss: 'one seat before the button' },
  BTN: { name: 'Button', gloss: 'the last seat to act after the flop' },
  SB: { name: 'Small blind', gloss: 'you already have half a big blind in' },
};

/** "3 players still to act", counting the blinds behind you. */
export function toActText(seat: AnyOpeningSeat, format: TableFormat = '6max'): string {
  const n = playersToAct(seat, format);
  return `${n} ${n === 1 ? 'player' : 'players'} still to act`;
}

/**
 * The size that follows "Raise" on a button: "Raise to 2.5bb" and "Open 2.5bb" both give
 * "to 2.5bb", whichever way the chart words its label.
 */
export function raiseSizeText(raiseLabel: string): string {
  const size = raiseLabel.replace(/^(raise|open)\s+(to\s+)?/i, '');
  return /^\d/.test(size) ? `to ${size}` : size;
}

/** The seat's plain name, or the label itself for a seat with no entry. */
export function seatName(seat: Seat): string {
  return seat in SEAT_INFO ? SEAT_INFO[seat as AnyOpeningSeat].name : seat;
}
