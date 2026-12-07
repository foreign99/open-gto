import { describe, expect, it } from 'vitest';
import { validatePreflopDataset } from '../../schema/validate-preflop';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import cash9Max from '../src/data/preflop/cash-9max-100bb.json';
import mtt6Max20 from '../src/data/preflop/mtt-6max-20bb.json';
import mtt6Max40 from '../src/data/preflop/mtt-6max-40bb.json';
import mtt9Max20 from '../src/data/preflop/mtt-9max-20bb.json';
import mtt9Max40 from '../src/data/preflop/mtt-9max-40bb.json';

describe('preflop JSON schema v2 validator (Cash & MTT)', () => {
  const datasets = [
    ['cash-6max-100bb', cash6Max, 35],
    ['cash-9max-100bb', cash9Max, 80],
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
    const broken = structuredClone(cash6Max);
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
});
