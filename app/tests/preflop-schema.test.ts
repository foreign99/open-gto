import { describe, expect, it } from 'vitest';
import { validatePreflopDataset } from '../../schema/validate-preflop';
import dataset6Max from '../src/data/preflop/6max.json';
import dataset9Max from '../src/data/preflop/9max.json';

describe('preflop JSON schema validator', () => {
  it('validates the full 6-max dataset (35 charts x 169 hands)', () => {
    const result = validatePreflopDataset(dataset6Max);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(dataset6Max.charts).toHaveLength(35);
  });

  it('validates the full 9-max dataset (80 charts x 169 hands)', () => {
    const result = validatePreflopDataset(dataset9Max);
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(dataset9Max.charts).toHaveLength(80);
  });

  it('rejects any hand whose frequencies do not sum to 100%', () => {
    const broken = structuredClone(dataset6Max);
    broken.charts[0].hands.AKs = { raise: 60, call: 20, fold: 15 };
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.path.includes('AKs'))).toBe(true);
  });

  it('rejects missing canonical hands', () => {
    const broken = structuredClone(dataset6Max);
    delete (broken.charts[0].hands as Record<string, unknown>)['72o'];
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.includes('Missing canonical hand "72o"'))).toBe(
      true,
    );
  });

  it('rejects invalid seat order for facing-open and facing-3bet', () => {
    const broken = structuredClone(dataset6Max);
    const facingOpen = broken.charts.find((c) => c.situation === 'facing-open');
    expect(facingOpen).toBeDefined();
    facingOpen!.heroSeat = 'UTG';
    facingOpen!.villainSeat = 'BTN';
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.includes('must act before hero'))).toBe(true);
  });

  it('rejects BB having an open chart', () => {
    const broken = structuredClone(dataset6Max);
    broken.charts[0].heroSeat = 'BB';
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.includes('BB cannot have an RFI open chart'))).toBe(
      true,
    );
  });
});
