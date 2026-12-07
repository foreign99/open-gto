import type { PreflopDataset } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import {
  describeSettings,
  formatBytes,
  formatRaiseSizes,
  formatRake,
  formatSizeList,
  formatSolvedDate,
  shortCommit,
  solvedProvenance,
  summariseChecks,
} from '../src/components/about/format';

function chart(heroSeat: string, openSizeBb: number, raiseLabel: string) {
  return { id: `${heroSeat}-${openSizeBb}`, situation: 'open', heroSeat, openSizeBb, raiseLabel };
}

const provenance = {
  engine: 'cfr-poker-lab sixmax-preflop',
  engineCommit: '9477fde18f95bda2115c33ac51a279de1a2a2e7f',
  params: {},
  iterations: 2500000,
  exploitabilityPctPot: 0.4213,
  realization: 'calibrated' as const,
  rake: { percentage: 5, capBb: 3 },
  solvedAt: '2026-03-07T10:15:00Z',
  checks: [
    { name: 'Deviation bound', passed: true, detail: 'Largest gain is small.' },
    { name: 'Repeat runs', passed: false, detail: 'Differs by 3 points.' },
  ],
};

const fixture = {
  schemaVersion: 3,
  gameType: 'cash',
  format: '6max',
  stackBb: 100,
  anteBb: 0,
  rakeProfile: { label: 'Online', percentage: 5, capBb: 3, environment: 'online' },
  source: { status: 'solved', label: 'Solved', provenance },
  isDevPlaceholder: false,
  charts: [
    chart('UTG', 2, 'Raise to 2bb'),
    chart('UTG', 2.5, 'Raise to 2.5bb'),
    chart('UTG', 3, 'Raise to 3bb'),
    chart('SB', 2.5, 'Raise to 3bb'),
  ],
} as unknown as PreflopDataset;

describe('solved rendering logic', () => {
  it('finds provenance on a solved dataset and not on a placeholder', () => {
    expect(solvedProvenance(fixture)).toBe(provenance);
    const placeholder = {
      ...fixture,
      isDevPlaceholder: true,
      source: { status: 'dev-placeholder', label: 'x' },
    } as PreflopDataset;
    expect(solvedProvenance(placeholder)).toBeNull();
  });

  it('refuses a solved dataset that is still flagged as placeholder', () => {
    expect(solvedProvenance({ ...fixture, isDevPlaceholder: true })).toBeNull();
  });

  it('reads the table settings from the data', () => {
    const settings = describeSettings(fixture);
    expect(settings.players).toBe(6);
    expect(settings.stackBb).toBe(100);
    expect(settings.raiseSizesBb).toEqual([2, 2.5, 3]);
    expect(settings.smallBlindExtraBb).toBe(0.5);
    expect(formatRaiseSizes(settings)).toBe(
      '2, 2.5 and 3 big blinds for every seat except the small blind. The small blind raises half a big blind more.',
    );
  });

  it('describes rake, commit, date and checks', () => {
    expect(formatRake(provenance.rake)).toBe(
      '5% of the pot, capped at 3 big blinds, taken only when a flop is seen.',
    );
    expect(formatRake(null)).toBe('No rake was taken.');
    expect(shortCommit(provenance.engineCommit)).toBe('9477fde');
    expect(formatSolvedDate(provenance.solvedAt)).toBe('7 March 2026');
    expect(formatSolvedDate('not a date')).toBe('not a date');
    expect(summariseChecks(provenance.checks)).toBe('1 of 2 checks passed.');
  });
});

describe('small formatters', () => {
  it('lists sizes and bytes', () => {
    expect(formatSizeList([2.5])).toBe('2.5 big blinds');
    expect(formatBytes(null)).toBe('Not recorded');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(3 * 1024 * 1024)).toBe('3.0 MB');
  });
});
