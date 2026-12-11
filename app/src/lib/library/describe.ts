// Plain words for what the library solved, built from the manifest so the screen says exactly what
// the files hold. Notes that are judgement rather than data live in src/content/library-notes.json.
import { describePotFraction } from '../postflop';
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

function raiseWords(raises: string): string {
  const r = raises.trim().toLowerCase();
  if (r === 'allin') return 'a raise is all in';
  const times = r.match(/^([\d.]+)x$/);
  if (times) return `raises go to ${times[1]} times the bet`;
  const sizes = percents(r);
  return sizes.length ? `raises are ${listOf(sizes)}` : `raises: ${raises}`;
}

const COUNT_WORDS = ['no', 'one', 'two', 'three', 'four'];

/** Sentences for the solved tree, the live river and the rake. */
export function describeLibraryTree(tree: LibraryTree, rake: { pct: number; capBb: number }): string[] {
  const raiseCap = COUNT_WORDS[tree.raiseCap] ?? String(tree.raiseCap);
  const lines = [
    `Flop: bets of ${listOf(percents(tree.flopBets))}; ${raiseWords(tree.flopRaises)}.`,
    `Turn: bets of ${listOf(percents(tree.turnBets))}; ${raiseWords(tree.turnRaises)}.`,
    `At most ${raiseCap} raise${tree.raiseCap === 1 ? '' : 's'} after a bet on each street. All in is an option once the stack is ${tree.allinSpr} times the pot or less.`,
  ];
  if (tree.donkBets === 'none') {
    lines.push('After calling on one street, the big blind does not bet first on the next.');
  }
  lines.push(
    `River: your browser solves it when you pick the card, with bets of ${listOf(percents(LIVE_RIVER.betSizes))}; ${raiseWords(LIVE_RIVER.raiseSizes)}.`,
    `Rake: ${rake.pct}% of the pot, capped at ${rake.capBb} big blinds.`,
  );
  return lines;
}
