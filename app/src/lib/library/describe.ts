// Plain words for what the library solved, built from the manifest so the screen says exactly what
// the files hold. Notes that are judgement rather than data live in src/content/library-notes.json.
import { describePotFraction, seatWords } from '../postflop';
import type { PotType } from './matchup';
import type { LibraryTree } from './pack';

/** The river the browser solves live, as Explore did before the library. */
export const LIVE_RIVER = { betSizes: '33%, 66%, 125%', raiseSizes: '60%' } as const;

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

/** Bets as words: "a third of the pot or all in". The tree lists an all-in bet as `allin`. */
function betWords(bets: string): string {
  const sizes = percents(bets);
  const allIn = bets.toLowerCase().includes('allin');
  if (sizes.length === 0) return 'the only bet is all in';
  return `bets of ${allIn ? `${listOf(sizes)} or all in` : listOf(sizes)}`;
}

function raiseWords(raises: string): string {
  const r = raises.trim().toLowerCase();
  if (r === 'allin') return 'a raise is all in';
  const times = r.match(/^([\d.]+)x$/);
  if (times) return `raises go to ${times[1]} times the bet`;
  const sizes = percents(r);
  return sizes.length ? `raises are ${listOf(sizes)}` : `raises: ${raises}`;
}

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four'];

/** The river is solved live in the browser for single-raised pots only. */
export function hasLiveRiver(potType: PotType): boolean {
  return potType === 'SRP';
}

/** Shown where the river would be solved in the browser, for a pot that cannot do it yet. */
export const NO_LIVE_RIVER = 'Solving the river in your browser is not available for this pot yet.';

interface TreeLines {
  /** The seat out of position, whose first bet the tree leaves out. The big blind when absent, null when the pots described differ in it. */
  oopSeat?: string | null;
  /** False for a pot whose river is not solved live. */
  liveRiver?: boolean;
}

/** "the big blind", or "the player under the gun" for the one seat name that does not take "the". */
function seatWithArticle(seat: string): string {
  return seat.toUpperCase() === 'UTG' ? 'the player under the gun' : `the ${seatWords(seat)}`;
}

/** Sentences for the solved tree, the live river and the rake. */
export function describeLibraryTree(tree: LibraryTree, rake: { pct: number; capBb: number }, { oopSeat = 'BB', liveRiver = true }: TreeLines = {}): string[] {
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
  lines.push(
    liveRiver
      ? `River: your browser solves it when you pick the card, with bets of ${listOf(percents(LIVE_RIVER.betSizes))}; ${raiseWords(LIVE_RIVER.raiseSizes)}.`
      : `River: ${NO_LIVE_RIVER}`,
    `Rake: ${rake.pct}% of the pot, capped at ${rake.capBb} big blinds.`,
  );
  return lines;
}
