import type { PreflopChart, PreflopDataset } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import { validatePreflopDataset } from '../../schema/validate-preflop';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import cash9Max from '../src/data/preflop/cash-9max-100bb.json';

const solved = () => structuredClone(cash6Max) as unknown as PreflopDataset;
const firstChart = (dataset: PreflopDataset): PreflopChart => dataset.charts[0];
const messages = (dataset: PreflopDataset) => validatePreflopDataset(dataset).errors.map((e) => e.message);

describe('close mark and notes in the chart schema', () => {
  it('accepts the shipped six-player charts with their EV gaps, close flags and notes', () => {
    expect(validatePreflopDataset(cash6Max).errors).toEqual([]);
  });

  it('still loads data that has none of the new fields', () => {
    expect(validatePreflopDataset(cash9Max).valid).toBe(true);
    const plain = solved();
    for (const chart of plain.charts) {
      delete chart.limitsNote;
      delete chart.namedNote;
      delete chart.provenance;
      for (const hand of Object.values(chart.hands)) {
        delete hand.evGapBb;
        delete hand.close;
      }
    }
    expect(validatePreflopDataset(plain).errors).toEqual([]);
  });

  it('rejects an EV gap that is not a number or null', () => {
    const broken = solved();
    (firstChart(broken).hands.AKs as unknown as Record<string, unknown>).evGapBb = '0.04';
    expect(messages(broken).some((m) => /evGapBb must be a finite number or null/.test(m))).toBe(true);
  });

  it('accepts a null EV gap on a hand that is not close', () => {
    const ok = solved();
    firstChart(ok).hands['72o'].evGapBb = null;
    firstChart(ok).hands['72o'].close = false;
    expect(validatePreflopDataset(ok).errors).toEqual([]);
  });

  it('rejects a close hand that has no EV gap', () => {
    const broken = solved();
    firstChart(broken).hands['72o'].evGapBb = null;
    firstChart(broken).hands['72o'].close = true;
    expect(messages(broken).some((m) => /marked close but has no evGapBb/.test(m))).toBe(true);
  });

  it('rejects a close flag that disagrees with the gap and the threshold', () => {
    const broken = solved();
    const hand = firstChart(broken).hands.AA;
    hand.close = true;
    expect(messages(broken).some((m) => /close flag does not follow the 0.05 bb threshold for AA/.test(m))).toBe(true);
  });

  it('rejects close counts that differ from the hands', () => {
    const broken = solved();
    firstChart(broken).provenance!.closeMark!.closeHandClasses += 1;
    expect(messages(broken).some((m) => /closeMark counts/.test(m))).toBe(true);
  });

  it('rejects empty notes', () => {
    const broken = solved();
    firstChart(broken).limitsNote = ' ';
    expect(messages(broken).some((m) => /limitsNote must be a non-empty string/.test(m))).toBe(true);
  });

  it('counts a gap exactly at the threshold as not close', () => {
    const edge = solved();
    const chart = firstChart(edge);
    const before = chart.hands['72o'];
    chart.hands['72o'] = { ...before, evGapBb: 0.05, close: false };
    expect(messages(edge).filter((m) => /72o/.test(m))).toEqual([]);
    chart.hands['72o'] = { ...before, evGapBb: 0.05, close: true };
    expect(messages(edge).some((m) => /threshold for 72o/.test(m))).toBe(true);
  });
});
