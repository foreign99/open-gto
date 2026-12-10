// The library installed in public/library, read the way the app reads it, so Explore tests pick
// their flops from whatever version is installed (pilot, v1-1 or later) instead of naming one.
import { readFileSync } from 'node:fs';
import { cardToDisplay } from '@schema/postflop-chunk';
import { canonicalFlop, flopCards, flopFeatures, matchFlop } from '../src/lib/library/flops';
import { availableMatchups, libraryEntries, type LibraryEntry, type LibraryManifest } from '../src/lib/library/manifest';
import { compareFlops, groupFlops, type NoticeLevel } from '../src/lib/library/texture';

const LIBRARY = new URL('../public/library/', import.meta.url);

function readInstalled(): LibraryManifest {
  const { version } = JSON.parse(readFileSync(new URL('current.json', LIBRARY), 'utf8')) as { version: string };
  return JSON.parse(readFileSync(new URL(`${version}/manifest.json`, LIBRARY), 'utf8')) as LibraryManifest;
}

export const manifest = readInstalled();
export const version = manifest.version;
export const matchups = availableMatchups(manifest);

/** A match-up's solved flops in manifest order. */
export function flopsOf(matchup: string): string[] {
  const have = new Set(libraryEntries(manifest, matchup).map((e) => e.flop));
  return manifest.flops.filter((f) => have.has(f));
}

export function entryOf(matchup: string, flop: string): LibraryEntry {
  return libraryEntries(manifest, matchup).find((e) => e.flop === flop)!;
}

const isPlain = (flop: string) => {
  const f = flopFeatures(canonicalFlop(flopCards(flop)));
  return f.pattern === 'rainbow' && f.pairing === 'none';
};

/** What Explore should open on: button against big blind when present, its first rainbow unpaired flop. */
export const DEFAULT_MATCHUP = matchups.includes('btn-vs-bb') ? 'btn-vs-bb' : matchups[0];
export const DEFAULT_FLOP = flopsOf(DEFAULT_MATCHUP).find(isPlain) ?? flopsOf(DEFAULT_MATCHUP)[0];

const RANK_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'jack', 'queen', 'king', 'ace'];
const SUIT_WORDS = ['clubs', 'diamonds', 'hearts', 'spades'];
const cardWords = (c: number) => `${RANK_WORDS[c >> 2]} of ${SUIT_WORDS[c & 3]}`;
const highToLow = (cards: number[]) => [...cards].sort((a, b) => b - a);

/** "king of clubs, nine of diamonds, three of hearts": the board's name for these cards, high to low. */
export function boardWords(flop: string | number[]): string {
  const cards = typeof flop === 'string' ? flopCards(flop) : flop;
  return highToLow(cards).map(cardWords).join(', ');
}

/** "K♣ 9♦ 3♥", high to low. */
export function symbols(flop: string | number[]): string {
  const cards = typeof flop === 'string' ? flopCards(flop) : flop;
  return highToLow(cards).map(cardToDisplay).join(' ');
}

const SUIT_CHARS = 'cdhs';
const nameOf = (cards: number[]) => highToLow(cards).map((c) => '23456789TJQKA'[c >> 2] + SUIT_CHARS[c & 3]).join('');

/** The same flop with its suits moved round (c to s, d to h, h to c, s to d): solved up to suits only. */
export function relabelled(flop: string): string {
  const swap = [3, 2, 0, 1];
  return nameOf(flopCards(flop).map((c) => ((c >> 2) << 2) | swap[c & 3]));
}

/** Every flop of the deck, in a fixed order. */
function* allFlops(): Generator<number[]> {
  for (let a = 51; a >= 0; a--) for (let b = a - 1; b >= 0; b--) for (let c = b - 1; c >= 0; c--) yield [a, b, c];
}

/**
 * The first flop (fixed deck order) that the match-up has not solved and whose closest solved flop
 * gives a notice of `level`. `typed` is the name to type, `shown` the solved flop Explore opens.
 */
export function unsolvedFlop(matchup: string, level: Exclude<NoticeLevel, 'none'>, where: (cards: number[]) => boolean = () => true) {
  const solved = flopsOf(matchup);
  for (const cards of allFlops()) {
    if (!where(cards)) continue;
    const hit = matchFlop(cards, solved);
    if (hit.kind !== 'nearest') continue;
    if (compareFlops(cards, flopCards(hit.flop)).level !== level) continue;
    return { typed: nameOf(cards), shown: hit.flop, cards };
  }
  throw new Error(`no unsolved flop with a ${level} notice for ${matchup}`);
}

/** Group headings of a match-up's solved list, in display order. */
export function groupTitles(matchup: string): string[] {
  return groupFlops(flopsOf(matchup)).map((g) => g.title);
}

/** A match-up's flop whose files are largest in total, and that size. */
export function largestFlop(matchup: string): { flop: string; bytes: number } {
  const e = [...libraryEntries(manifest, matchup)].sort((a, b) => b.bytes.spot + b.bytes.turns - (a.bytes.spot + a.bytes.turns))[0];
  return { flop: e.flop, bytes: e.bytes.spot + e.bytes.turns };
}

/**
 * What Explore should show for `cards`: the board (typed cards when solved up to suits, else the
 * closest solved flop), the notice's first sentence ('' when solved) and its level.
 */
export function expectedView(matchup: string, cards: number[]): { board: string; text: string; level: NoticeLevel | 'none-solved' } {
  const hit = matchFlop(cards, flopsOf(matchup));
  if (hit.kind === 'same') return { board: boardWords(cards), text: '', level: 'none' };
  if (hit.kind === 'none') {
    return { board: '', text: `No solved flop for this match-up has the same suits and pairing as ${symbols(cards)} yet. Try another flop.`, level: 'none-solved' };
  }
  return {
    board: boardWords(hit.flop),
    text: `Showing ${symbols(hit.flop)}, the closest solved flop to ${symbols(cards)}.`,
    level: compareFlops(cards, flopCards(hit.flop)).level,
  };
}

const FIXTURE = new URL('../tests/fixtures/library/', import.meta.url);
export const FIXTURE_MANIFEST = JSON.parse(readFileSync(new URL('manifest.json', FIXTURE), 'utf8')) as LibraryManifest;

/**
 * Serves the small committed fixture library (one pilot flop, tests/fixtures/library) in place of
 * the installed one, for tests that compare against values the library tool wrote for that flop.
 */
export async function serveFixtureLibrary(page: import('@playwright/test').Page): Promise<void> {
  const v = FIXTURE_MANIFEST.version;
  await page.route('**/library/current.json', (route) => route.fulfill({ json: { version: v } }));
  await page.route(`**/library/${v}/**`, (route) => {
    const path = new URL(route.request().url()).pathname.split(`/library/${v}/`)[1];
    return route.fulfill({ status: 200, body: readFileSync(new URL(path, FIXTURE)), contentType: path.endsWith('.json') ? 'application/json' : 'application/octet-stream' });
  });
}
