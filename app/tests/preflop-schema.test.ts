import type { PreflopChart } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import { OPEN_SIZES_BB, OPENING_SEATS_6MAX } from '../../schema/preflop.types';
import { validatePreflopDataset } from '../../schema/validate-preflop';
import { computeRangeSummary } from '../src/lib/preflop';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import cash9Max from '../src/data/preflop/cash-9max-100bb.json';
import mtt6Max20 from '../src/data/preflop/mtt-6max-20bb.json';
import mtt6Max40 from '../src/data/preflop/mtt-6max-40bb.json';
import mtt9Max20 from '../src/data/preflop/mtt-9max-20bb.json';
import mtt9Max40 from '../src/data/preflop/mtt-9max-40bb.json';

describe('preflop JSON schema v3 validator (Cash & MTT)', () => {
  const datasets = [
    ['cash-6max-100bb', cash6Max, 15],
    ['cash-9max-100bb', cash9Max, 8],
    ['mtt-6max-40bb', mtt6Max40, 35],
    ['mtt-9max-40bb', mtt9Max40, 80],
    ['mtt-6max-20bb', mtt6Max20, 35],
    ['mtt-9max-20bb', mtt9Max20, 80],
  ] as const;

  for (const [name, data, expectedCount] of datasets) {
    it(`validates ${name} (${expectedCount} charts x 169 hands)`, () => {
      const result = validatePreflopDataset(data);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
      expect(data.charts).toHaveLength(expectedCount);
    });
  }

  it('accepts the optional evBb on a cell, and refuses a value that is not a number or null', () => {
    const chart = cash6Max.charts.find((c) => c.openSizeBb === 2.5)!;
    expect(chart.hands.AA).toHaveProperty('evBb');
    const ok = structuredClone(cash6Max);
    Object.assign(ok.charts[0].hands.AA, { evBb: { fold: 0, raise: 1.2, allin: null } });
    expect(validatePreflopDataset(ok).errors).toEqual([]);
    const broken = structuredClone(cash6Max);
    Object.assign(broken.charts[0].hands.AA, { evBb: { fold: 0, raise: 'x' } });
    const result = validatePreflopDataset(broken);
    expect(result.errors.map((e) => e.message)).toContain('Hand "AA" evBb raise must be a finite number or null');
  });

  it('rejects any hand whose raise + allin + call + fold does not sum to 100%', () => {
    const broken = structuredClone(mtt6Max20);
    broken.charts[0].hands.AKs = { raise: 50, allin: 40, call: 0, fold: 5 };
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.path.includes('AKs'))).toBe(true);
  });

  it('rejects non-zero rake on MTT ChipEV datasets', () => {
    const broken = structuredClone(mtt6Max40);
    broken.rakeProfile.percentage = 5;
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.path === 'rakeProfile.percentage')).toBe(true);
  });

  it('rejects missing canonical hands', () => {
    const broken = structuredClone(cash6Max);
    delete (broken.charts[0].hands as Record<string, unknown>)['72o'];
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.includes('Missing canonical hand "72o"'))).toBe(
      true,
    );
  });

  it('rejects invalid seat order for facing-open and BB opening', () => {
    const broken = structuredClone(mtt9Max40);
    broken.charts[0].heroSeat = 'BB';
    const facingOpen = broken.charts.find((c) => c.situation === 'facing-open')!;
    facingOpen.heroSeat = 'UTG';
    facingOpen.villainSeat = 'BTN';
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.includes('BB cannot have an RFI open chart'))).toBe(
      true,
    );
    expect(result.errors.some((e) => e.message.includes('must act before hero'))).toBe(true);
  });

  describe('release opening charts', () => {
    const openCharts = cash6Max.charts.filter((c) => c.situation === 'open');

    it('has 15 opening charts: five seats by three sizes, with the expected ids', () => {
      expect(openCharts).toHaveLength(15);
      for (const seat of OPENING_SEATS_6MAX) {
        for (const size of OPEN_SIZES_BB) {
          const id = `cash-100bb-6max-${seat}-open-${size}`;
          const chart = openCharts.find((c) => c.id === id);
          expect(chart, id).toBeDefined();
          expect(chart?.openSizeBb).toBe(size);
        }
      }
    });

    it('labels the SB raise half a big blind above the table size', () => {
      const sb = openCharts.find((c) => c.id === 'cash-100bb-6max-SB-open-2.5');
      expect(sb?.raiseLabel).toBe('Raise to 3bb');
      const btn = openCharts.find((c) => c.id === 'cash-100bb-6max-BTN-open-2.5');
      expect(btn?.raiseLabel).toBe('Raise to 2.5bb');
    });

    it('opens fewer hands at 3bb than at 2bb from every seat', () => {
      // Single steps can go the other way by a fraction of a point (UTG and CO at 2.5bb are
      // within the solver's noise), so only the full step is compared.
      for (const seat of OPENING_SEATS_6MAX) {
        const played = [2, 3].map((size) => {
          const chart = openCharts.find(
            (c) => c.heroSeat === seat && c.openSizeBb === size,
          ) as PreflopChart;
          return computeRangeSummary(chart).playedPct;
        });
        expect(played[0], seat).toBeGreaterThan(played[1]);
      }
    });

    it('never widens a seat by more than 1 point when the raise size steps up, unless the wider chart says why', () => {
      // The 2.5bb charts measure three-bet pots and the 3bb charts do not yet, so 3bb can open
      // more than 2.5bb. Such a chart must carry the note that says so.
      for (const seat of OPENING_SEATS_6MAX) {
        const charts = OPEN_SIZES_BB.map(
          (size) => openCharts.find((c) => c.heroSeat === seat && c.openSizeBb === size) as PreflopChart,
        );
        const played = charts.map((chart) => computeRangeSummary(chart).playedPct);
        for (let step = 1; step < played.length; step++) {
          if (played[step] - played[step - 1] <= 1) continue;
          expect(charts[step].namedNote, `${seat} step ${step}`).toContain('Three-bet pots are not yet measured for this raise size.');
        }
      }
    });

    it('rejects a missing opening chart', () => {
      const broken = structuredClone(cash6Max);
      broken.charts = broken.charts.filter((c) => c.id !== 'cash-100bb-6max-CO-open-3');
      const result = validatePreflopDataset(broken);
      expect(result.valid).toBe(false);
      expect(result.errors.some((e) => e.message.includes('CO at 3bb'))).toBe(true);
    });
  });

  it('rejects duplicate chart ids', () => {
    const broken = structuredClone(cash6Max);
    broken.charts[1].id = broken.charts[0].id;
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.includes('Duplicate chart id'))).toBe(true);
  });

  it('rejects a chart without a valid openSizeBb', () => {
    for (const bad of [undefined, 0, -1, Number.NaN, '2.5']) {
      const broken = structuredClone(cash6Max) as unknown as {
        charts: Record<string, unknown>[];
      };
      broken.charts[0].openSizeBb = bad;
      const result = validatePreflopDataset(broken);
      expect(result.valid, String(bad)).toBe(false);
      expect(result.errors.some((e) => e.path === 'charts[0].openSizeBb')).toBe(true);
    }
  });

  it('rejects schema version 2', () => {
    const broken = { ...structuredClone(cash6Max), schemaVersion: 2 };
    expect(validatePreflopDataset(broken).valid).toBe(false);
  });

  it('requires provenance on solved datasets and accepts it when complete', () => {
    const solved = {
      ...structuredClone(cash6Max),
      isDevPlaceholder: false,
      source: { status: 'solved', label: 'Solved' },
    };
    const missing = validatePreflopDataset(solved);
    expect(missing.valid).toBe(false);
    expect(missing.errors.some((e) => e.path === 'source.provenance')).toBe(true);

    const complete = {
      ...solved,
      source: {
        status: 'solved',
        label: 'Solved',
        provenance: {
          engine: 'cfr-poker-lab sixmax-preflop',
          engineCommit: '9477fde18f95bda2115c33ac51a279de1a2a2e7f',
          params: { stack: 100 },
          iterations: 1000,
          exploitabilityPctPot: 1.2,
          realization: 'flat',
          rake: { percentage: 5, capBb: 3 },
          solvedAt: '2026-12-07',
          checks: [{ name: 'stability', passed: true, detail: 'max change 0.4 points' }],
          closeMark: { thresholdBb: 0.05 },
        },
      },
    };
    expect(validatePreflopDataset(complete).errors).toEqual([]);
  });

  it('rejects a placeholder flag that disagrees with source.status', () => {
    const broken = structuredClone(mtt9Max40);
    broken.isDevPlaceholder = false;
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.path === 'source.status')).toBe(true);
  });
});
