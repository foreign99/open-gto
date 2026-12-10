import type {
  DecodedChunkNode,
  DecodedNodeAction,
  DecodedPostflopChunk,
  PostflopActionKind,
} from './postflop.types.ts';

const MAGIC = 'OGTO';
const ACTION_KINDS: readonly PostflopActionKind[] = [
  'Fold',
  'Check',
  'Call',
  'Bet',
  'Raise',
  'AllIn',
];

const RANK_CHARS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;
const SUIT_CHARS = ['c', 'd', 'h', 's'] as const;
const SUIT_SYMBOLS = ['♣', '♦', '♥', '♠'] as const;

export function cardToString(card: number): string {
  const rank = card >> 2;
  const suit = card & 3;
  return `${RANK_CHARS[rank]}${SUIT_CHARS[suit]}`;
}

export function cardToDisplay(card: number): string {
  const rank = card >> 2;
  const suit = card & 3;
  return `${RANK_CHARS[rank]}${SUIT_SYMBOLS[suit]}`;
}

export function cardFromString(token: string): number {
  const rankIdx = RANK_CHARS.indexOf(token[0]?.toUpperCase() as (typeof RANK_CHARS)[number]);
  const suitIdx = SUIT_CHARS.indexOf(token[1]?.toLowerCase() as (typeof SUIT_CHARS)[number]);
  if (rankIdx === -1 || suitIdx === -1) {
    throw new Error(`Invalid card token "${token}"`);
  }
  return rankIdx * 4 + suitIdx;
}

export function decodeCombo(packed: number): [number, number] {
  return [packed & 0xff, (packed >> 8) & 0xff];
}

export function comboToHandKey(c1: number, c2: number): string {
  const r1 = c1 >> 2;
  const r2 = c2 >> 2;
  const s1 = c1 & 3;
  const s2 = c2 & 3;
  const hi = Math.max(r1, r2);
  const lo = Math.min(r1, r2);
  if (hi === lo) return `${RANK_CHARS[hi]}${RANK_CHARS[lo]}`;
  return `${RANK_CHARS[hi]}${RANK_CHARS[lo]}${s1 === s2 ? 's' : 'o'}`;
}

export function formatPostflopActionLabel(kind: PostflopActionKind, potPct: number): string {
  if (kind === 'Fold' || kind === 'Check' || kind === 'Call') return kind;
  if (kind === 'AllIn') return potPct > 0 ? `All-In (${potPct}%)` : 'All-In';
  return `${kind} ${potPct}%`;
}

export function decodePostflopChunk(buffer: ArrayBuffer | Uint8Array): DecodedPostflopChunk {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  if (bytes.byteLength < 18) {
    throw new Error('OGTO chunk truncated: smaller than 18-byte header');
  }

  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  if (magic !== MAGIC) {
    throw new Error(`Invalid OGTO magic "${magic}"`);
  }

  // Version 1 stores strategies in 5% steps (rows sum to 20), version 2 in 1% steps (rows sum to 100).
  const version = view.getUint8(4);
  if (version !== 1 && version !== 2) {
    throw new Error(`Unsupported OGTO version ${version}`);
  }
  const strategyStepPct = version === 1 ? 5 : 1;

  const streetByte = view.getUint8(5);
  const street: 'flop' | 'turn' = streetByte === 0 ? 'flop' : 'turn';
  const boardLen = view.getUint8(6);
  const board: number[] = [];
  for (let i = 0; i < boardLen; i++) {
    board.push(view.getUint8(7 + i));
  }

  const startingPot = view.getUint16(11, true);
  const effectiveStack = view.getUint16(13, true);
  const exploitabilityPct = view.getUint16(15, true) / 100;
  const flags = view.getUint8(17);
  const is16BitSolved = (flags & 1) !== 0;

  let offset = 18;
  const readU8 = () => {
    const val = view.getUint8(offset);
    offset += 1;
    return val;
  };
  const readU16 = () => {
    const val = view.getUint16(offset, true);
    offset += 2;
    return val;
  };
  const readSlice = (len: number) => {
    const slice = bytes.slice(offset, offset + len);
    offset += len;
    return slice;
  };

  const oopCount = readU16();
  const oopCombos = new Uint16Array(oopCount);
  for (let i = 0; i < oopCount; i++) oopCombos[i] = readU16();

  const ipCount = readU16();
  const ipCombos = new Uint16Array(ipCount);
  for (let i = 0; i < ipCount; i++) ipCombos[i] = readU16();

  let turnIsoCard: Uint8Array | null = null;
  let turnSuitPerm: Uint8Array | null = null;
  if (street === 'flop') {
    turnIsoCard = readSlice(52);
    turnSuitPerm = readSlice(52 * 4);
  }

  const nodeCount = readU16();
  const nodes: DecodedChunkNode[] = [];
  const textDecoder = new TextDecoder();

  for (let i = 0; i < nodeCount; i++) {
    const nodeType = readU8();
    const actingPlayerByte = readU8();
    const pot = readU16();
    const remainingStack = readU16();
    const reachFreqPct = readU16() / 100;

    if (nodeType === 0) {
      const actingPlayer: 'oop' | 'ip' = actingPlayerByte === 0 ? 'oop' : 'ip';
      const handCount = actingPlayer === 'oop' ? oopCount : ipCount;
      const actionCount = readU8();
      const actions: DecodedNodeAction[] = [];

      for (let a = 0; a < actionCount; a++) {
        const kindByte = readU8();
        const kind = ACTION_KINDS[kindByte] ?? 'Check';
        const amount = readU16();
        const potPct = readU16();
        const aggFreqPct = readU16() / 100;
        const childNodeIdx = readU16();
        actions.push({
          kind,
          amount,
          potPct,
          aggFreqPct,
          childNodeIdx,
          label: formatPostflopActionLabel(kind, potPct),
        });
      }

      const strategies = readSlice(handCount * actionCount);
      const actingWeights = readSlice(handCount);
      nodes.push({
        type: 'decision',
        actingPlayer,
        pot,
        remainingStack,
        reachFreqPct,
        actions,
        strategies,
        actingWeights,
        strategyStepPct,
      });
    } else if (nodeType === 1) {
      const lineIdLen = readU8();
      const lineIdBytes = readSlice(lineIdLen);
      const lineId = textDecoder.decode(lineIdBytes);
      const hasTurnChunks = readU8() === 1;
      const oopWeights = readSlice(oopCount);
      const ipWeights = readSlice(ipCount);
      nodes.push({
        type: 'chance',
        pot,
        remainingStack,
        reachFreqPct,
        lineId,
        hasTurnChunks,
        oopWeights,
        ipWeights,
      });
    } else if (nodeType === 2) {
      const oopWeights = readSlice(oopCount);
      const ipWeights = readSlice(ipCount);
      nodes.push({
        type: 'turn-leaf',
        pot,
        remainingStack,
        reachFreqPct,
        oopWeights,
        ipWeights,
      });
    } else {
      nodes.push({
        type: 'terminal',
        pot,
        remainingStack,
        reachFreqPct,
      });
    }
  }

  return {
    version,
    street,
    board,
    startingPot,
    effectiveStack,
    exploitabilityPct,
    is16BitSolved,
    oopCombos,
    ipCombos,
    turnIsoCard,
    turnSuitPerm,
    nodes,
  };
}

/**
 * Applies a suit permutation (canonicalSuit -> displayedSuit) to a decoded turn chunk
 * when loading an isomorphic turn card.
 */
export function remapChunkSuits(
  chunk: DecodedPostflopChunk,
  requestedToCanonicalSuit: Uint8Array,
): DecodedPostflopChunk {
  const isIdentity =
    requestedToCanonicalSuit[0] === 0 &&
    requestedToCanonicalSuit[1] === 1 &&
    requestedToCanonicalSuit[2] === 2 &&
    requestedToCanonicalSuit[3] === 3;
  if (isIdentity) return chunk;

  const canonicalToDisplay = new Uint8Array(4);
  for (let s = 0; s < 4; s++) {
    canonicalToDisplay[requestedToCanonicalSuit[s]] = s;
  }

  const remapCard = (card: number) => ((card >> 2) << 2) | canonicalToDisplay[card & 3];
  const remapCombos = (combos: Uint16Array) => {
    const out = new Uint16Array(combos.length);
    for (let i = 0; i < combos.length; i++) {
      const [c1, c2] = decodeCombo(combos[i]);
      const m1 = remapCard(c1);
      const m2 = remapCard(c2);
      const lo = Math.min(m1, m2);
      const hi = Math.max(m1, m2);
      out[i] = lo | (hi << 8);
    }
    return out;
  };

  return {
    ...chunk,
    board: chunk.board.map(remapCard),
    oopCombos: remapCombos(chunk.oopCombos),
    ipCombos: remapCombos(chunk.ipCombos),
  };
}

/**
 * Shows a whole flop chunk under a suit relabelling, for a flop that is the same as a stored
 * one up to suits. `displayToStoredSuit[s]` is the stored suit for displayed suit `s`.
 * Board and combos move to the displayed suits. The turn tables are rewritten so that
 * `turnIsoCard[displayedCard]` still names the stored canonical turn card and
 * `turnSuitPerm` maps displayed suits straight to that card's canonical suits; a turn chunk
 * remapped with it (remapChunkSuits) comes out in the displayed suits.
 */
export function remapFlopChunkSuits(
  chunk: DecodedPostflopChunk,
  displayToStoredSuit: Uint8Array,
): DecodedPostflopChunk {
  const moved = remapChunkSuits(chunk, displayToStoredSuit);
  if (moved === chunk || !chunk.turnIsoCard || !chunk.turnSuitPerm) return moved;
  const storedCard = (card: number) => ((card >> 2) << 2) | displayToStoredSuit[card & 3];
  const iso = new Uint8Array(52);
  const perm = new Uint8Array(52 * 4);
  for (let card = 0; card < 52; card++) {
    const stored = storedCard(card);
    iso[card] = chunk.turnIsoCard[stored];
    for (let s = 0; s < 4; s++) {
      perm[card * 4 + s] = chunk.turnSuitPerm[stored * 4 + displayToStoredSuit[s]];
    }
  }
  return { ...moved, turnIsoCard: iso, turnSuitPerm: perm };
}

/**
 * Converts a combo array + quantized u8 (0..255) weights into postflop-solver's
 * 1,326-element Float32Array raw range vector for Tier C live browser river solves.
 */
export function combosToRawRange(combos: Uint16Array, weights: Uint8Array): Float32Array {
  const raw = new Float32Array(1326);
  for (let i = 0; i < combos.length; i++) {
    const w = (weights[i] ?? 0) / 255;
    if (w <= 0) continue;
    const [c1, c2] = decodeCombo(combos[i]);
    const lo = Math.min(c1, c2);
    const hi = Math.max(c1, c2);
    // Exact postflop-solver card_pair_to_index(c1, c2) formula: c1 * (101 - c1) / 2 + c2 - 1
    const idx = (lo * (101 - lo)) / 2 + hi - 1;
    if (idx >= 0 && idx < 1326) {
      raw[idx] = w;
    }
  }
  return raw;
}
