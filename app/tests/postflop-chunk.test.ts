import { describe, expect, it } from 'vitest';
import { classifyComboHandGroup } from '../../schema/hand-groups';
import {
  cardFromString,
  combosToRawRange,
  decodePostflopChunk,
  remapChunkSuits,
} from '../../schema/postflop-chunk';

function packCombo(c1: string, c2: string): number {
  const a = cardFromString(c1);
  const b = cardFromString(c2);
  return Math.min(a, b) | (Math.max(a, b) << 8);
}

describe('postflop hand groups classifier', () => {
  const boardAs7d2c = ['As', '7d', '2c'].map(cardFromString);
  const boardJsTs6d = ['Js', 'Ts', '6d'].map(cardFromString);

  it('classifies sets, flushes, straights, two pair, overpairs, top pair, draws, and air', () => {
    expect(classifyComboHandGroup(packCombo('7h', '7c'), boardAs7d2c)).toBe('strong-made');
    expect(classifyComboHandGroup(packCombo('Ah', '7s'), boardAs7d2c)).toBe('two-pair');
    expect(classifyComboHandGroup(packCombo('Kh', 'Kc'), boardJsTs6d)).toBe('overpair');
    expect(classifyComboHandGroup(packCombo('Ah', 'Kd'), boardAs7d2c)).toBe('top-pair');
    expect(classifyComboHandGroup(packCombo('Kh', '7s'), boardAs7d2c)).toBe('mid-weak-pair');
    expect(classifyComboHandGroup(packCombo('As', '4s'), boardJsTs6d)).toBe('draws');
    expect(classifyComboHandGroup(packCombo('9h', '8d'), boardJsTs6d)).toBe('draws');
    expect(classifyComboHandGroup(packCombo('Kh', 'Qc'), boardAs7d2c)).toBe('air');
  });
});

describe('postflop OGTO v1 binary chunk utilities', () => {
  it('maps quantized combo weights into postflop-solver 1326-element raw range vector', () => {
    const combos = new Uint16Array([packCombo('2c', '2d'), packCombo('Ah', 'As')]);
    const weights = new Uint8Array([255, 128]);
    const raw = combosToRawRange(combos, weights);
    expect(raw.length).toBe(1326);
    expect(raw[0]).toBeCloseTo(1.0, 3);
    expect(raw[1325]).toBeCloseTo(128 / 255, 3);
  });

  it('decodes minimal OGTO v1 binary chunk and applies suit isomorphism remap', () => {
    // Minimal 1-node turn chunk on JsTs6dKc with 1 OOP combo (KcKd) & 1 IP combo (AhAs)
    const buf = new ArrayBuffer(64);
    const bytes = new Uint8Array(buf);
    const view = new DataView(buf);
    bytes.set([79, 71, 84, 79], 0); // "OGTO"
    view.setUint8(4, 1); // version 1
    view.setUint8(5, 1); // street = turn
    view.setUint8(6, 4); // boardLen = 4
    const board = ['Js', 'Ts', '6d', 'Kc'].map(cardFromString);
    board.forEach((c, idx) => view.setUint8(7 + idx, c));
    view.setUint16(11, 100, true); // startingPot
    view.setUint16(13, 900, true); // effectiveStack
    view.setUint16(15, 35, true); // exploitability 0.35%
    view.setUint8(17, 1); // is16Bit

    let off = 18;
    view.setUint16(off, 1, true);
    off += 2;
    view.setUint16(off, packCombo('Kc', 'Qd'), true);
    off += 2;
    view.setUint16(off, 1, true);
    off += 2;
    view.setUint16(off, packCombo('Ah', 'As'), true);
    off += 2;
    view.setUint16(off, 1, true); // 1 node (turn-leaf)
    off += 2;
    view.setUint8(off++, 2); // turn-leaf
    view.setUint8(off++, 255);
    view.setUint16(off, 120, true);
    off += 2;
    view.setUint16(off, 880, true);
    off += 2;
    view.setUint16(off, 5000, true);
    off += 2;
    view.setUint8(off++, 255); // oop weight
    view.setUint8(off++, 200); // ip weight

    const decoded = decodePostflopChunk(bytes.slice(0, off));
    expect(decoded.street).toBe('turn');
    expect(decoded.exploitabilityPct).toBeCloseTo(0.35, 3);
    expect(decoded.nodes[0].type).toBe('turn-leaf');

    // Swap clubs(0) <-> hearts(2) to map canonical Kc -> displayed Kh
    const remapped = remapChunkSuits(decoded, new Uint8Array([2, 1, 0, 3]));
    expect(remapped.board[3]).toBe(cardFromString('Kh'));
  });
});
