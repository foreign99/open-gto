// Plain words for what the library solved, built from the manifest so the screen says exactly what
// the files hold. Notes that are judgement rather than data live in src/content/library-notes.json.
import { describePotFraction, seatWords } from '../postflop';
import type { PotType } from './matchup';
import type { LibraryTree } from './pack';

/** River sizes in the browser solver's syntax: percents of the pot, `a` for all in. */
export interface LiveRiverSizes {
  betSizes: string;
  raiseSizes: string;
}

/**
 * The river the browser solves live, per pot kind. Single-raised pots keep the sizes Explore used
 * before the library, richer than their library tree. Three-bet pots bet a third or three quarters
 * of the pot and raise all in; four-bet pots only bet all in, so no raise is left.
 */
export const LIVE_RIVER: Readonly<Record<PotType, LiveRiverSizes>> = {
  SRP: { betSizes: '33%, 66%, 125%', raiseSizes: '60%' },
  '3BP': { betSizes: '33%, 75%', raiseSizes: 'a' },
  '4BP': { betSizes: 'a', raiseSizes: '' },
};

/** True for an all-in size: `a` in the browser solver, `allin` in the library tree. */
function isAllIn(size: string): boolean {
  const s = size.trim().toLowerCase();
  return s === 'a' || s === 'allin';
}

function percents(list: string): number[] {
  return list
    .split(',')
    .map((s) => Number(s.replace('%', '').trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
}

function listOf(sizes: number[]): string {
  const words = sizes.map(describePotFraction);
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`;
}

/** Bets as words: "a third of the pot or all in". */
function betWords(bets: string): string {
  const sizes = percents(bets);
  const allIn = bets.split(',').some(isAllIn);
  if (sizes.length === 0) return 'the only bet is all in';
  return `bets of ${allIn ? `${listOf(sizes)} or all in` : listOf(sizes)}`;
}

function raiseWords(raises: string): string {
  const r = raises.trim().toLowerCase();
  if (isAllIn(r)) return 'a raise is all in';
  const times = r.match(/^([\d.]+)x$/);
  if (times) return `raises go to ${times[1]} times the bet`;
  const sizes = percents(r);
  return sizes.length ? `raises are ${listOf(sizes)}` : `raises: ${raises}`;
}

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four'];

interface TreeLines {
  /** The seat out of position, whose first bet the tree leaves out. The big blind when absent, null when the pots described differ in it. */
  oopSeat?: string | null;
  /** The sizes of the river solved live. The single-raised ones when absent. */
  river?: LiveRiverSizes;
}

/** "River: your browser solves it ...", naming the sizes. A river with no raise size leaves raises out. */
function liveRiverLine({ betSizes, raiseSizes }: LiveRiverSizes): string {
  const bets = `${percents(betSizes).length > 0 ? ', with' : ', and'} ${betWords(betSizes)}`;
  const raises = raiseSizes.trim() ? `; ${raiseWords(raiseSizes)}` : '';
  return `River: your browser solves it when you pick the card${bets}${raises}. The first player may bet even after calling on the turn.`;
}

/** "the big blind", or "the player under the gun" for the one seat name that does not take "the". */
function seatWithArticle(seat: string): string {
  return seat.toUpperCase() === 'UTG' ? 'the player under the gun' : `the ${seatWords(seat)}`;
}

/** Sentences for the solved tree, the live river and the rake. */
export function describeLibraryTree(tree: LibraryTree, rake: { pct: number; capBb: number }, { oopSeat = 'BB', river = LIVE_RIVER.SRP }: TreeLines = {}): string[] {
  const raiseCap = COUNT_WORDS[tree.raiseCap] ?? String(tree.raiseCap);
  const lines = [
    `Flop: ${betWords(tree.flopBets)}; ${raiseWords(tree.flopRaises)}.`,
    `Turn: ${betWords(tree.turnBets)}; ${raiseWords(tree.turnRaises)}.`,
    `At most ${raiseCap} raise${tree.raiseCap === 1 ? '' : 's'} after a bet on each street. All in is an option once the stack is ${tree.allinSpr} times the pot or less.`,
  ];
  if (tree.donkBets === 'none') {
    const who = oopSeat === null ? 'the player who acts first' : seatWithArticle(oopSeat);
    lines.push(`After calling on one street, ${who} does not bet first on the next.`);
  }
  lines.push(liveRiverLine(river), `Rake: ${rake.pct}% of the pot, capped at ${rake.capBb} big blinds.`);
  return lines;
}
