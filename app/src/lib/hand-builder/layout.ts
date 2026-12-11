import type { Seat } from '@schema/preflop.types';
import { clockwiseFrom, positionsFor } from '../hands';

export type TableSize = 6 | 9;

/** A full table: physical seats 1 to `tableSize`, the button on the last one. */
export interface TableLayout {
  tableSize: TableSize;
  button: number;
  /** Seat numbers in order of action before the flop, the big blind last. */
  order: readonly number[];
  /** Position name of each seat. */
  names: Readonly<Record<number, Seat>>;
}

const cache = new Map<TableSize, TableLayout>();

/**
 * The hand builder seats everyone at a full table with the button on the last seat, so the
 * small blind is seat 1 and the big blind seat 2. The record keeps physical seat numbers;
 * the screens show position names.
 */
export function layoutFor(tableSize: TableSize): TableLayout {
  const known = cache.get(tableSize);
  if (known) return known;
  const seats = Array.from({ length: tableSize }, (_, i) => i + 1);
  const button = tableSize;
  const names = positionsFor(seats, button) ?? {};
  const layout: TableLayout = { tableSize, button, order: clockwiseFrom(seats, 2), names };
  cache.set(tableSize, layout);
  return layout;
}

/** The seat number that has this position name, or null. */
export function seatNamed(layout: TableLayout, name: string): number | null {
  const found = layout.order.find((seat) => layout.names[seat] === name);
  return found ?? null;
}

export const LONG_NAMES: Readonly<Record<string, string>> = {
  UTG: 'Under the gun',
  'UTG+1': 'Under the gun plus one',
  'UTG+2': 'Under the gun plus two',
  LJ: 'Lojack',
  HJ: 'Hijack',
  CO: 'Cutoff',
  BTN: 'Button',
  SB: 'Small blind',
  BB: 'Big blind',
};

/** "Cutoff" for CO. Unknown names come back as they are. */
export function longName(name: string): string {
  return LONG_NAMES[name] ?? name;
}
