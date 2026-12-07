import type { ManifestSpotEntry, PostflopManifest } from '@schema/postflop.types';
import { describe, expect, it } from 'vitest';
import {
  formatRakeLabel,
  manifestToVerification,
  toSpotVerification,
} from '../src/lib/postflop-verification';

type Formation = PostflopManifest['formations'][number];

const cashFormation: Formation = {
  id: 'cash-100bb-btn-bb-srp',
  label: 'BTN vs BB',
  gameType: 'cash',
  formats: ['6max', '9max'],
  stackBb: 100,
  potType: 'SRP',
  oopSeat: 'BB',
  ipSeat: 'BTN',
  startingPot: 55,
  effectiveStack: 975,
  rakeRate: 0.05,
  rakeCap: 30,
  anteBb: 0,
  riverBetSizes: '33%',
  riverRaiseSizes: '60%',
};

const mttFormation: Formation = {
  ...cashFormation,
  id: 'mtt-40bb-btn-bb-srp',
  gameType: 'mtt',
  stackBb: 40,
  rakeRate: 0,
  rakeCap: 0,
  anteBb: 1,
};

const cashSpot: ManifestSpotEntry = {
  spotKey: 'cash-100bb-btn-bb-srp:As7d2c',
  formationId: cashFormation.id,
  flop: 'As7d2c',
  texture: 'ace-high-dry',
  flopPath: 'x/flop.bin',
  turnBasePath: 'x/turn',
  exploitabilityPct: 0.675,
  maxRoundingDriftPct: 3.21,
  flopBytesRaw: 8793,
  flopBytesBr: 3775,
  turnChunkCount: 196,
  turnBytesBrTotal: 975289,
  solvedAt: '2026-12-07',
};

describe('toSpotVerification', () => {
  it('maps a manifest entry to the figures About shows', () => {
    expect(toSpotVerification(cashSpot, cashFormation)).toEqual({
      spotId: 'cash-100bb-btn-bb-srp:As7d2c',
      label: 'Button raised, big blind called. Flop: A♠ 7♦ 2♣',
      board: 'A♠ 7♦ 2♣',
      exploitabilityPctPot: 0.675,
      maxRoundingDriftPct: 3.21,
      flopChunkBytes: 3775,
      turnChunkCount: 196,
      turnChunkBytes: 975289,
      rakeLabel: '5% (3bb cap)',
    });
  });

  it('uses null for figures the manifest does not carry', () => {
    const partial = { ...cashSpot, exploitabilityPct: undefined } as unknown as ManifestSpotEntry;
    const result = toSpotVerification(partial, undefined);
    expect(result.exploitabilityPctPot).toBeNull();
    expect(result.rakeLabel).toBeNull();
    expect(result.label).toBe(cashSpot.spotKey);
  });
});

describe('formatRakeLabel', () => {
  it('describes a rake-free game by its ante', () => {
    expect(formatRakeLabel(mttFormation)).toBe('0%, 1bb ante');
  });
});

describe('manifestToVerification', () => {
  it('returns one entry per cash spot and skips tournament spots', () => {
    const manifest = {
      version: 1,
      generatedAt: '2026-12-07',
      formations: [cashFormation, mttFormation],
      spots: [
        cashSpot,
        { ...cashSpot, spotKey: 'mtt:JsTs6d', formationId: mttFormation.id, flop: 'JsTs6d' },
      ],
    } as PostflopManifest;
    const result = manifestToVerification(manifest);
    expect(result.map((r) => r.spotId)).toEqual([cashSpot.spotKey]);
  });
});
