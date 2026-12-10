import type { HandAction } from '@schema/hand.types';
import { act, deal, newEntry, newSetup, skip, type Entry, type EntrySetup } from '../../src/lib/hand-builder/entry';

export type Move = { skip: number } | { deal: string[] } | HandAction;

export function setupAt(seat: number, cards: [string, string], extra: Partial<EntrySetup> = {}): EntrySetup {
  return { ...newSetup('2026-12-09'), heroSeat: seat, heroCards: cards, ...extra };
}

/** Plays moves in order. Throws with the engine's reason when one is refused. */
export function play(setup: EntrySetup, moves: readonly Move[]): Entry {
  let entry = newEntry(setup);
  for (const move of moves) {
    const result = 'skip' in move ? skip(entry, move.skip) : 'deal' in move ? deal(entry, move.deal) : act(entry, move);
    if (!result.ok) throw new Error(result.reason);
    entry = result.entry;
  }
  return entry;
}

/** Hand A: hero on the button (seat 6) with A♥ K♦ in a single raised pot to the river. */
export const HAND_A: readonly Move[] = [
  { skip: 6 },
  { seat: 6, act: 'raise', to: 2.5 },
  { seat: 1, act: 'fold' },
  { seat: 2, act: 'call' },
  { deal: ['Qs', '7d', '2c'] },
  { seat: 2, act: 'check' },
  { seat: 6, act: 'bet', to: 1.8 },
  { seat: 2, act: 'call' },
  { deal: ['5h'] },
  { seat: 2, act: 'check' },
  { seat: 6, act: 'check' },
  { deal: ['2d'] },
  { seat: 2, act: 'bet', to: 6.8 },
  { seat: 6, act: 'call' },
];

/** Hand B: hero on the button with A♠ Q♠ three-bets the cutoff and wins on the flop. */
export const HAND_B: readonly Move[] = [
  { skip: 5 },
  { seat: 5, act: 'raise', to: 2.5 },
  { seat: 6, act: 'raise', to: 7.5 },
  { seat: 1, act: 'fold' },
  { seat: 2, act: 'fold' },
  { seat: 5, act: 'call' },
  { deal: ['Kh', '8c', '3d'] },
  { seat: 5, act: 'check' },
  { seat: 6, act: 'bet', to: 5.4 },
  { seat: 5, act: 'fold' },
];
