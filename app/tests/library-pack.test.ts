import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  cardFromString,
  cardToString,
  decodeCombo,
  decodePostflopChunk,
  remapChunkSuits,
  remapFlopChunkSuits,
} from '../../schema/postflop-chunk';
import type { DecodedDecisionNode, DecodedPostflopChunk } from '../../schema/postflop.types';
import { aggregateMatrixCells } from '../src/lib/postflop';
import { flopCards, suitMapBetween } from '../src/lib/library/flops';
import { LibraryLoader, LibraryLoadError, type Progress } from '../src/lib/library/loader';
import type { LibraryManifest } from '../src/lib/library/manifest';
import {
  chunkInTenths,
  readFlopChunkBytes,
  readSpotHeader,
  readTurnChunkBytes,
  sha256Hex,
} from '../src/lib/library/pack';

// Fixtures from scripts/library-reference.mjs: one pilot flop (BTN vs BB, Q♣9♣6♣) and the values
// the library tool's own decoder (cfr-library tools/ogto.js) reports for it.
const FIX = resolve(__dirname, 'fixtures/library');
const read = (p: string) => new Uint8Array(readFileSync(resolve(FIX, p)));
const manifest = JSON.parse(readFileSync(resolve(FIX, 'manifest.json'), 'utf8')) as LibraryManifest;
const entry = manifest.entries[0];
const spotBytes = read(entry.files.spot);
const turnsBytes = read(entry.files.turns);

interface RefNode {
  type: string;
  pot: number;
  stack: number;
  reach: number;
  player?: number;
  actions?: { kind: string; amount: number; potPct: number; aggFreq: number; child: number }[];
  strategiesSha256?: string;
  weightsSha256?: string;
  lineId?: string;
  hasTurns?: boolean;
}
interface RefChunk {
  version: number;
  street: string;
  board: number[];
  startingPot: number;
  effectiveStack: number;
  oopCombos: number;
  ipCombos: number;
  turnIsoSha256: string | null;
  turnSuitPermSha256: string | null;
  nodes: RefNode[];
}
const ref = JSON.parse(readFileSync(resolve(FIX, 'reference.json'), 'utf8')) as {
  header: { library: string; flop: { rawLength: number }; chipsPerBb: number; ogtoVersion: number; turnsSha256: string; turnLines: { line: string; cards: number }[] };
  flop: RefChunk;
  cells: Record<string, Record<string, number[]>>;
  turns: { line: string; card: number; rawSha256: string; summary: RefChunk; cells: Record<string, Record<string, number[]>> }[];
};
const sample = JSON.parse(readFileSync(resolve(FIX, 'sample.json'), 'utf8')) as {
  nodes: { chunk: { kind: 'flop' | 'turn'; line?: string; card?: number }; index: number; player: number; actions: { type: string; chips: number }[]; hands: Record<string, number[]> }[];
};

async function expectSameChunk(chunk: DecodedPostflopChunk, want: RefChunk) {
  expect(chunk.version).toBe(want.version);
  expect(chunk.street).toBe(want.street);
  expect(chunk.board).toEqual(want.board);
  expect(chunk.startingPot).toBe(want.startingPot);
  expect(chunk.effectiveStack).toBe(want.effectiveStack);
  expect(chunk.oopCombos.length).toBe(want.oopCombos);
  expect(chunk.ipCombos.length).toBe(want.ipCombos);
  if (want.turnIsoSha256) expect(await sha256Hex(chunk.turnIsoCard!)).toBe(want.turnIsoSha256);
  if (want.turnSuitPermSha256) expect(await sha256Hex(chunk.turnSuitPerm!)).toBe(want.turnSuitPermSha256);
  expect(chunk.nodes.length).toBe(want.nodes.length);
  for (const [i, node] of chunk.nodes.entries()) {
    const w = want.nodes[i];
    expect(node.type, `node ${i}`).toBe(w.type);
    expect(node.pot).toBe(w.pot);
    expect(node.remainingStack).toBe(w.stack);
    expect(node.reachFreqPct).toBeCloseTo(w.reach * 100, 6);
    if (node.type === 'decision') {
      expect(node.actingPlayer).toBe(w.player === 0 ? 'oop' : 'ip');
      expect(node.strategyStepPct).toBe(1);
      expect(
        node.actions.map((a) => [a.kind, a.amount, a.potPct, Math.round(a.aggFreqPct * 100), a.childNodeIdx]),
      ).toEqual(w.actions!.map((a) => [a.kind, a.amount, a.potPct, Math.round(a.aggFreq * 10000), a.child]));
      expect(await sha256Hex(node.strategies)).toBe(w.strategiesSha256);
      expect(await sha256Hex(node.actingWeights)).toBe(w.weightsSha256);
    }
    if (node.type === 'chance') {
      expect(node.lineId).toBe(w.lineId);
      expect(node.hasTurnChunks).toBe(w.hasTurns);
    }
  }
}

function expectCells(chunk: DecodedPostflopChunk, want: Record<string, Record<string, number[]>>) {
  for (const [idx, cells] of Object.entries(want)) {
    const node = chunk.nodes[Number(idx)] as DecodedDecisionNode;
    const combos = node.actingPlayer === 'oop' ? chunk.oopCombos : chunk.ipCombos;
    const got = aggregateMatrixCells(node, combos, chunk.board);
    expect(Object.keys(got).sort()).toEqual(Object.keys(cells).sort());
    for (const [hand, freqs] of Object.entries(cells)) {
      got[hand].freqs.forEach((f, k) => expect(f, `${idx} ${hand}`).toBeCloseTo(freqs[k], 3));
    }
  }
}

const TYPE_OF_KIND: Record<string, string> = { Fold: 'fold', Check: 'check', Call: 'call', Bet: 'bet', Raise: 'raise', AllIn: 'allin' };

/** Compares a decoded node with the solver's own numbers in the tool's sample, hand by hand. */
function expectMatchesSolver(chunk: DecodedPostflopChunk, s: (typeof sample.nodes)[number]) {
  const node = chunk.nodes[s.index] as DecodedDecisionNode;
  expect(node.type).toBe('decision');
  expect(node.actingPlayer).toBe(s.player === 0 ? 'oop' : 'ip');
  const amount = (a: { type: string; chips: number }) => (['bet', 'raise', 'allin'].includes(a.type) ? a.chips : 0);
  // a solver action that was merged away counts toward the kept action nearest in amount (tools/library.js keptIndex)
  const kept = s.actions.map((a) => {
    const k = node.actions.findIndex((c) => TYPE_OF_KIND[c.kind] === a.type && (a.type === 'call' || c.amount === a.chips));
    if (k >= 0) return k;
    let best = 0;
    node.actions.forEach((c, i) => {
      const d = Math.abs(amount(a) - (c.kind === 'Call' ? 0 : c.amount));
      const bd = Math.abs(amount(a) - (node.actions[best].kind === 'Call' ? 0 : node.actions[best].amount));
      if (d < bd) best = i;
    });
    return best;
  });
  const combos = node.actingPlayer === 'oop' ? chunk.oopCombos : chunk.ipCombos;
  const na = node.actions.length;
  let checked = 0;
  combos.forEach((packed, h) => {
    const [a, b] = decodeCombo(packed);
    const name = cardToString(Math.max(a, b)) + cardToString(Math.min(a, b));
    const rec = s.hands[name];
    if (!rec || !(rec[0] > 0)) return;
    const merged = new Array(na).fill(0);
    rec.slice(1).forEach((p, j) => (merged[kept[j]] += p));
    for (let k = 0; k < na; k++) {
      expect(Math.abs(merged[k] - node.strategies[h * na + k] / 100), `${name} action ${k}`).toBeLessThanOrEqual(0.011);
    }
    checked++;
  });
  expect(checked).toBeGreaterThan(100);
}

describe('library pack reader on a real pilot flop', () => {
  it('reads the .spot header the tool wrote', () => {
    const header = readSpotHeader(spotBytes);
    expect(header.library).toBe(ref.header.library);
    expect(header.chipsPerBb).toBe(100);
    expect(header.ogtoVersion).toBe(2);
    expect(header.turnsSha256).toBe(ref.header.turnsSha256);
    expect(header.turns.map((l) => ({ line: l.line, cards: l.cards.length }))).toEqual(ref.header.turnLines);
  });

  it('decodes the flop chunk to the same nodes, strategies and grid cells as the tool', async () => {
    const header = readSpotHeader(spotBytes);
    const raw = await readFlopChunkBytes(spotBytes, header);
    expect(raw.length).toBe(ref.header.flop.rawLength);
    const chunk = decodePostflopChunk(raw);
    await expectSameChunk(chunk, ref.flop);
    expectCells(chunk, ref.cells);
  });

  it('decodes turn chunks sliced from the whole .turns file', async () => {
    const header = readSpotHeader(spotBytes);
    for (const t of ref.turns) {
      const raw = await readTurnChunkBytes(header, turnsBytes, t.line, t.card);
      expect(await sha256Hex(raw)).toBe(t.rawSha256);
      const chunk = decodePostflopChunk(raw);
      await expectSameChunk(chunk, t.summary);
      expectCells(chunk, t.cells);
    }
  });

  it('agrees hand by hand with the solver sample the tool kept', async () => {
    const header = readSpotHeader(spotBytes);
    const flop = decodePostflopChunk(await readFlopChunkBytes(spotBytes, header));
    for (const s of sample.nodes) {
      const chunk =
        s.chunk.kind === 'flop'
          ? flop
          : decodePostflopChunk(await readTurnChunkBytes(header, turnsBytes, s.chunk.line!, s.chunk.card!));
      expectMatchesSolver(chunk, s);
    }
  });

  it('turns hundredths of a big blind into the tenths the app uses', async () => {
    const header = readSpotHeader(spotBytes);
    const chunk = chunkInTenths(decodePostflopChunk(await readFlopChunkBytes(spotBytes, header)), 100);
    expect(chunk.startingPot).toBe(55);
    expect(chunk.effectiveStack).toBe(975);
    const root = chunk.nodes[0] as DecodedDecisionNode;
    expect(root.pot).toBe(55);
    expect(root.actions.map((a) => a.amount)).toEqual(
      (ref.flop.nodes[0].actions ?? []).map((a) => Math.round(a.amount / 10)),
    );
  });
});

describe('suit-relabelled flops', () => {
  it('shows a stored flop and its turns in the player suits', async () => {
    const header = readSpotHeader(spotBytes);
    const stored = decodePostflopChunk(await readFlopChunkBytes(spotBytes, header));
    const shownFlop = flopCards('Qh9h6h');
    const map = suitMapBetween(shownFlop, stored.board)!;
    const shown = remapFlopChunkSuits(stored, map);
    expect([...shown.board].sort((a, b) => b - a)).toEqual(shownFlop);

    // Root strategy of a combo equals the stored strategy of its relabelled twin.
    const root = shown.nodes[0] as DecodedDecisionNode;
    const toStored = (c: number) => ((c >> 2) << 2) | map[c & 3];
    const shownIdx = Array.from(shown.oopCombos).findIndex((p) => {
      const [a, b] = decodeCombo(p);
      return cardToString(Math.max(a, b)) === 'Ah' && cardToString(Math.min(a, b)) === 'Kh';
    });
    const [sa, sb] = decodeCombo(shown.oopCombos[shownIdx]).map(toStored);
    const storedIdx = Array.from(stored.oopCombos).findIndex((p) => p === (Math.min(sa, sb) | (Math.max(sa, sb) << 8)));
    expect(storedIdx).toBe(shownIdx);
    const na = root.actions.length;
    expect(root.strategies.slice(shownIdx * na, shownIdx * na + na)).toEqual(
      (stored.nodes[0] as DecodedDecisionNode).strategies.slice(storedIdx * na, storedIdx * na + na),
    );

    // Every live turn card of a line opens a turn chunk whose board is the shown flop plus that card.
    const line = (shown.nodes.find((n) => n.type === 'chance' && n.hasTurnChunks) as { lineId: string }).lineId;
    for (const name of ['2c', 'Ts', 'Ah', '5h']) {
      const card = cardFromString(name);
      const canon = shown.turnIsoCard![card];
      const perm = shown.turnSuitPerm!.slice(card * 4, card * 4 + 4);
      const turn = remapChunkSuits(decodePostflopChunk(await readTurnChunkBytes(header, turnsBytes, line, canon)), perm);
      expect([...turn.board].sort((a, b) => b - a), name).toEqual([...shownFlop, card].sort((a, b) => b - a));
    }
  });
});

function fakeFetch(files: Record<string, Uint8Array | object>, calls: string[], fail?: (url: string) => Response | Error | null) {
  return async (url: string): Promise<Response> => {
    calls.push(url);
    const f = fail?.(url);
    if (f instanceof Error) throw f;
    if (f) return f;
    const body = files[url];
    if (!body) return new Response('missing', { status: 404 });
    if (body instanceof Uint8Array) return new Response(body as BodyInit, { status: 200 });
    return new Response(JSON.stringify(body), { status: 200 });
  };
}

describe('LibraryLoader', () => {
  const base = '/lib';
  const v = manifest.version;
  const files = {
    [`${base}/current.json`]: { version: v },
    [`${base}/${v}/manifest.json`]: manifest,
    [`${base}/${v}/${entry.files.spot}`]: spotBytes,
    [`${base}/${v}/${entry.files.turns}`]: turnsBytes,
  };

  it('loads a flop and a turn from whole files, once each', async () => {
    const calls: string[] = [];
    const loader = new LibraryLoader(fakeFetch(files, calls), base);
    const m = await loader.manifest();
    const spot = await loader.spot(m.version, m.entries[0]);
    expect(spot.flop.startingPot).toBe(55);
    const seen: Progress[] = [];
    await loader.turns(m.version, m.entries[0], (p) => seen.push(p));
    const t = ref.turns[0];
    const turn = await loader.turnChunk(m.version, spot, t.line, t.card);
    expect(turn.board).toEqual(t.summary.board);
    await loader.turnChunk(m.version, spot, ref.turns[1].line, ref.turns[1].card);
    expect(calls.filter((c) => c.endsWith('.turns'))).toHaveLength(1);
    expect(seen.at(-1)).toEqual({ loaded: turnsBytes.length, total: turnsBytes.length });
  });

  it('refuses a file whose sha256 does not match the manifest', async () => {
    const bad = spotBytes.slice();
    bad[bad.length - 1] ^= 0xff;
    const loader = new LibraryLoader(fakeFetch({ ...files, [`${base}/${v}/${entry.files.spot}`]: bad }, []), base);
    const m = await loader.manifest();
    await expect(loader.spot(m.version, m.entries[0])).rejects.toMatchObject({ kind: 'integrity' });
  });

  it('reports a failed fetch in plain words and retries cleanly', async () => {
    const calls: string[] = [];
    let offline = true;
    const loader = new LibraryLoader(
      fakeFetch(files, calls, () => (offline ? new TypeError('Failed to fetch') : null)),
      base,
    );
    const err = await loader.manifest().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(LibraryLoadError);
    expect((err as LibraryLoadError).message).toBe('The solved library did not load. Check your connection and try again.');
    offline = false;
    const m = await loader.manifest();
    expect(m.entries).toHaveLength(1);
  });

  it('never fetches a path that leaves the version folder', async () => {
    const calls: string[] = [];
    const loader = new LibraryLoader(fakeFetch(files, calls), base);
    for (const path of ['../current.json', 'files/../../x.spot', '/abs.spot', 'https://evil.test/a.spot', 'files//a.spot', 'a\\b.spot']) {
      await expect(loader.file(v, path, 1, 'x')).rejects.toMatchObject({ kind: 'format' });
    }
    await expect(loader.file('..', entry.files.spot, 1, 'x')).rejects.toMatchObject({ kind: 'format' });
    expect(calls).toEqual([]);
    const bad = new LibraryLoader(fakeFetch({ [`${base}/current.json`]: { version: '..' } }, []), base);
    await expect(bad.manifest()).rejects.toMatchObject({ kind: 'format' });
  });

  it('fails on 404 and on a partial body, whatever the status', async () => {
    const loader = new LibraryLoader(
      fakeFetch(files, [], (url) => (url.endsWith('.spot') ? new Response('x', { status: 206 }) : null)),
      base,
    );
    const m = await loader.manifest();
    await expect(loader.spot(m.version, m.entries[0])).rejects.toMatchObject({ kind: 'integrity' });
    const missing = new LibraryLoader(fakeFetch({}, []), base);
    await expect(missing.manifest()).rejects.toMatchObject({ kind: 'http' });
  });
});
