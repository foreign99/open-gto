// Local check, skipped unless pointed at a library and the tool: every flop chunk and every turn
// chunk of every entry, read with the app's reader and with the library tool's own decoder, must
// agree node by node and byte by byte.
//
//   LIBRARY_DIR=<library-out> LIBRARY_TOOL=<cfr-library>/tools/ogto.js npx vitest run tests/library-pilot.test.ts
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePostflopChunk } from '../../schema/postflop-chunk';
import type { LibraryManifest } from '../src/lib/library/manifest';
import { readFlopChunkBytes, readSpotHeader, readTurnChunkBytes, sha256Hex } from '../src/lib/library/pack';

const DIR = process.env.LIBRARY_DIR;
const TOOL = process.env.LIBRARY_TOOL;

interface ToolNode {
  type: string;
  player?: number;
  pot: number;
  stack: number;
  strategies?: Uint8Array;
  weights?: Uint8Array;
  actions?: { kind: string; amount: number; child: number }[];
}
interface ToolChunk {
  board: number[];
  nodes: ToolNode[];
}
interface Tool {
  readSpotHeader(b: Buffer): unknown;
  readFlopChunk(b: Buffer, h: unknown): Buffer;
  readTurnChunk(h: unknown, t: Buffer, line: string, card: number, isRange: boolean): Buffer;
  decodeChunk(b: Buffer): ToolChunk;
}

function expectSame(app: ReturnType<typeof decodePostflopChunk>, tool: ToolChunk, where: string) {
  expect(app.board, where).toEqual(tool.board);
  expect(app.nodes.length, where).toBe(tool.nodes.length);
  app.nodes.forEach((n, i) => {
    const t = tool.nodes[i];
    expect([n.type, n.pot, n.remainingStack], `${where} node ${i}`).toEqual([t.type, t.pot, t.stack]);
    if (n.type === 'decision') {
      expect(Buffer.from(n.strategies).equals(Buffer.from(t.strategies!)), `${where} node ${i} strategies`).toBe(true);
      expect(Buffer.from(n.actingWeights).equals(Buffer.from(t.weights!)), `${where} node ${i} weights`).toBe(true);
      expect(n.actions.map((a) => [a.kind, a.amount, a.childNodeIdx])).toEqual(t.actions!.map((a) => [a.kind, a.amount, a.child]));
    }
  });
}

describe.skipIf(!DIR || !TOOL)('every chunk of a local library against the tool', () => {
  it('agrees on every flop and turn chunk', async () => {
    const tool = createRequire(import.meta.url)(resolve(TOOL!)) as Tool;
    const manifest = JSON.parse(readFileSync(join(DIR!, 'manifest.json'), 'utf8')) as LibraryManifest;
    let turnChunks = 0;
    for (const e of manifest.entries) {
      const spot = readFileSync(join(DIR!, e.files.spot));
      const turns = readFileSync(join(DIR!, e.files.turns));
      expect(await sha256Hex(spot), e.id).toBe(e.sha256.spot);
      expect(await sha256Hex(turns), e.id).toBe(e.sha256.turns);
      const header = readSpotHeader(new Uint8Array(spot));
      const th = tool.readSpotHeader(spot);
      const flopRaw = await readFlopChunkBytes(new Uint8Array(spot), header);
      expect(Buffer.from(flopRaw).equals(tool.readFlopChunk(spot, th)), e.id).toBe(true);
      expectSame(decodePostflopChunk(flopRaw), tool.decodeChunk(Buffer.from(flopRaw)), `${e.id} flop`);
      for (const l of header.turns) {
        for (const [card] of l.cards) {
          const raw = await readTurnChunkBytes(header, new Uint8Array(turns), l.line, card);
          const want = tool.readTurnChunk(th, turns, l.line, card, false);
          expect(Buffer.from(raw).equals(want), `${e.id} ${l.line} ${card}`).toBe(true);
          expectSame(decodePostflopChunk(raw), tool.decodeChunk(want), `${e.id} ${l.line} ${card}`);
          turnChunks++;
        }
      }
    }
    console.log(`checked ${manifest.entries.length} flops and ${turnChunks} turn chunks`);
  }, 600_000);
});
