// Reader for the solved library's packed files (format owned by cfr-library tools/ogto.js).
//   <flop>.spot   "OGLS", u8 pack version 1, 3 zero bytes, u32 LE header length, the JSON header,
//                 then the flop chunk compressed with raw deflate at header.flop.offset.
//   <flop>.turns  every turn chunk compressed on its own with raw deflate, back to back;
//                 header.turns lists [card, offset, length, rawLength] per flop line.
// Chunks inside are OGTO v2: 1% strategy steps, amounts in header.chipsPerBb chips per big blind.
import { decodePostflopChunk } from '@schema/postflop-chunk';
import type { DecodedChunkNode, DecodedPostflopChunk } from '@schema/postflop.types';

const PACK_MAGIC = 'OGLS';
const PACK_VERSION = 1;

export interface LibraryTree {
  flopBets: string;
  flopRaises: string;
  turnBets: string;
  turnRaises: string;
  riverBets: string;
  riverRaises: string;
  donkBets: string;
  raiseCap: number;
  allinSpr: number;
  forceAllinSpr: number;
  mergeThreshold: number;
}

export interface PackHeader {
  schema: string;
  library: string;
  role: string;
  flop: { offset: number; length: number; rawLength: number; sha256Raw: string };
  /** `potType` and `opener` are absent in version v1-1 packs: single-raised, the seat before `-vs-` raised. */
  matchup: { id: string; terminalKey: string; oop: string; ip: string; potBb: number; stackBb: number; potType?: string; opener?: string };
  /** Where the ranges came from. `inReview` is set when that table is still in review. */
  ranges?: { inReview?: boolean };
  chipsPerBb: number;
  ogtoVersion: number;
  strategySteps: number;
  tree: LibraryTree;
  rake: { pct: number; capBb: number };
  solve: { targetPctPot: number; reachedPctPot: number; iterations: number };
  solvedAt: string;
  turnsBytes: number;
  turnsSha256: string;
  /** Per flop line: [canonical turn card, offset, length, raw length]. */
  turns: { line: string; cards: [number, number, number, number][] }[];
}

export class PackError extends Error {}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function readSpotHeader(spot: Uint8Array): PackHeader {
  const magic = String.fromCharCode(...spot.subarray(0, 4));
  if (spot.length < 12 || magic !== PACK_MAGIC) throw new PackError('not a library .spot file');
  if (spot[4] !== PACK_VERSION) throw new PackError(`pack version ${spot[4]} is not supported`);
  const length = new DataView(spot.buffer, spot.byteOffset, spot.byteLength).getUint32(8, true);
  const header = JSON.parse(new TextDecoder().decode(spot.subarray(12, 12 + length))) as PackHeader;
  if (header.flop.offset !== 12 + length) throw new PackError('flop offset does not follow the header');
  return header;
}

/** The flop chunk's raw OGTO bytes, checked against the header's length and sha256. */
export async function readFlopChunkBytes(spot: Uint8Array, header: PackHeader): Promise<Uint8Array> {
  const { offset, length, rawLength, sha256Raw } = header.flop;
  if (offset + length !== spot.length) throw new PackError('flop chunk length does not match the header');
  const raw = await inflateRaw(spot.subarray(offset, offset + length));
  if (raw.length !== rawLength || (await sha256Hex(raw)) !== sha256Raw) {
    throw new PackError('flop chunk does not match its sha256');
  }
  return raw;
}

/** One turn chunk's raw OGTO bytes, sliced from the whole .turns file. */
export async function readTurnChunkBytes(
  header: PackHeader,
  turns: Uint8Array,
  line: string,
  card: number,
): Promise<Uint8Array> {
  const entry = header.turns.find((l) => l.line === line)?.cards.find((c) => c[0] === card);
  if (!entry) throw new PackError(`no turn chunk for line ${line}, card ${card}`);
  const [, offset, length, rawLength] = entry;
  if (offset + length > turns.length) throw new PackError('turn chunk runs past the end of the file');
  const raw = await inflateRaw(turns.subarray(offset, offset + length));
  if (raw.length !== rawLength) throw new PackError('turn chunk raw length does not match the table');
  return raw;
}

/**
 * Library chunks count chips in hundredths of a big blind; the rest of the app (board band,
 * decision text, the live river solver) works in tenths. Rounds to the nearest tenth.
 */
export function chunkInTenths(chunk: DecodedPostflopChunk, chipsPerBb: number): DecodedPostflopChunk {
  if (chipsPerBb === 10) return chunk;
  const scale = (x: number) => Math.round((x * 10) / chipsPerBb);
  const nodes = chunk.nodes.map((node): DecodedChunkNode => {
    const base = { ...node, pot: scale(node.pot), remainingStack: scale(node.remainingStack) };
    if (base.type !== 'decision') return base;
    return { ...base, actions: base.actions.map((a) => ({ ...a, amount: scale(a.amount) })) };
  });
  return {
    ...chunk,
    startingPot: scale(chunk.startingPot),
    effectiveStack: scale(chunk.effectiveStack),
    nodes,
  };
}

/** Decodes a library chunk into the app's units. */
export function decodeLibraryChunk(raw: Uint8Array, header: PackHeader): DecodedPostflopChunk {
  return chunkInTenths(decodePostflopChunk(raw), header.chipsPerBb);
}
