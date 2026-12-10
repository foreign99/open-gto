import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import statusFile from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import {
  createVsRaiseLibrary,
  findVsRaiseChart,
  getVsRaiseCell,
  getVsRaiseChart,
  heroSeatsFor,
  isVsRaiseChartReady,
  listVsRaiseCharts,
  loadVsRaiseLibrary,
  situationsWithCharts,
  villainSeatsFor,
  vsRaiseLegend,
  vsRaiseNotes,
} from '../src/lib/vs-raise';
import { buildVsRaiseSession } from '../src/lib/vs-raise-drill';

const dataset = data as unknown as VsRaiseDataset;
const status = statusFile as unknown as VsRaiseStatusFile;
const library = createVsRaiseLibrary(dataset, status);
const id = (rest: string) => `cash-100bb-6max-${rest}-2.5`;

describe('listing charts', () => {
  it('lists the 29 ready charts: 14 facing an open and 15 facing a three-bet', () => {
    expect(listVsRaiseCharts(library)).toHaveLength(29);
    expect(listVsRaiseCharts(library, { situation: 'facing-open' })).toHaveLength(14);
    expect(listVsRaiseCharts(library, { situation: 'facing-3bet' })).toHaveLength(15);
    expect(situationsWithCharts(library)).toEqual(['facing-open', 'facing-3bet']);
  });

  it('filters by seat and villain seat, in table order', () => {
    expect(heroSeatsFor(library, 'facing-open')).toEqual(['HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(villainSeatsFor(library, 'facing-open', 'BB')).toEqual(['UTG', 'HJ', 'CO', 'BTN']);
    expect(villainSeatsFor(library, 'facing-3bet', 'UTG')).toEqual(['HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(findVsRaiseChart(library, 'facing-open', 'BTN', 'CO')?.id).toBe(id('BTN-vs-CO-facing-open'));
    expect(findVsRaiseChart(library, 'facing-open', 'BB', 'SB')).toBeUndefined();
  });

  it('loads the same set through the lazy loader', async () => {
    const loaded = await loadVsRaiseLibrary();
    expect(loaded.charts.map((c) => c.id)).toEqual(library.charts.map((c) => c.id));
  });
});

describe('cells', () => {
  const btn = getVsRaiseChart(library, id('BTN-vs-CO-facing-open'))!;
  const utg = getVsRaiseChart(library, id('UTG-vs-HJ-facing-3bet'))!;

  it('give shares, weight, gap, close flag and the most frequent action', () => {
    const cell = getVsRaiseCell(btn, '55')!;
    expect(cell).toMatchObject({ hand: '55', combos: 6, weight: 1, inRange: true, isClose: true, best: 'call', mostFrequent: 'raise' });
    expect(cell.shares).toEqual({ fold: 0, call: 39.9, raise: 60.1, allin: 0 });
    expect(cell.gapBb).toBe(0.0011);
  });

  it('tell a hand the opener never opened from a hand that folds', () => {
    const notOpened = getVsRaiseCell(utg, '22')!;
    expect(notOpened).toMatchObject({ inRange: false, weight: 0, shares: null, isClose: false });
    const folds = getVsRaiseCell(utg, 'KQo')!;
    expect(folds).toMatchObject({ inRange: true, mostFrequent: 'fold' });
    expect(folds.shares?.fold).toBe(100);
  });

  it('treats a stored hand under 0.05 weight as out of range', () => {
    const rare = getVsRaiseCell(utg, 'K6s')!;
    expect(rare.weight).toBeLessThan(0.05);
    expect(rare.inRange).toBe(false);
    expect(rare.shares).not.toBeNull();
  });
});

describe('legend', () => {
  it('lists the actions the chart takes, the grey cells and the close mark', () => {
    const utg = getVsRaiseChart(library, id('UTG-vs-HJ-facing-3bet'))!;
    expect(vsRaiseLegend(utg).map((e) => e.key)).toEqual(['fold', 'call', 'allin', 'not-in-range', 'close']);
    expect(vsRaiseLegend(utg).find((e) => e.key === 'allin')?.label).toBe('All-in 100bb');
  });

  it('has no grey line facing an open, where every hand is in range', () => {
    const btn = getVsRaiseChart(library, id('BTN-vs-CO-facing-open'))!;
    expect(vsRaiseLegend(btn).map((e) => e.key)).toEqual(['fold', 'call', 'raise', 'close']);
  });
});

describe('notes come from the status file', () => {
  it('resolves note keys to text, in order', () => {
    const notes = vsRaiseNotes(library, id('UTG-vs-HJ-facing-3bet'));
    expect(notes).toEqual([status.noteTexts.general, status.noteTexts.allinFourBet]);
  });

  it('changes when the status file changes, with no code change', () => {
    const edited = structuredClone(status);
    edited.noteTexts.general = 'Reviewed text.';
    edited.charts[id('BTN-vs-CO-facing-open')].notes = ['general'];
    expect(vsRaiseNotes(createVsRaiseLibrary(dataset, edited), id('BTN-vs-CO-facing-open'))).toEqual(['Reviewed text.']);
  });
});

/** Mirrors the nine-player placeholder guard tests: the flag decides, and every way in is closed. */
describe('not-ready guard', () => {
  const allin = id('HJ-vs-UTG-facing-4bet-allin');

  it('reads the ready flag from the status file', () => {
    expect(isVsRaiseChartReady(status, allin)).toBe(false);
    expect(isVsRaiseChartReady(status, id('BTN-vs-CO-facing-open'))).toBe(true);
    expect(isVsRaiseChartReady(status, 'no-such-chart')).toBe(false);
  });

  it('never lists a chart that is not ready', () => {
    expect(listVsRaiseCharts(library, { situation: 'facing-4bet-allin' })).toEqual([]);
    expect(library.charts.some((c) => !status.charts[c.id].ready)).toBe(false);
    expect(heroSeatsFor(library, 'facing-4bet-allin')).toEqual([]);
  });

  it('never opens a chart that is not ready by its id, as an address would', () => {
    expect(getVsRaiseChart(library, allin)).toBeUndefined();
    expect(findVsRaiseChart(library, 'facing-4bet-allin', 'HJ', 'UTG')).toBeUndefined();
    expect(vsRaiseNotes(library, allin)).toEqual([]);
  });

  it('never deals a chart that is not ready', () => {
    const session = buildVsRaiseSession(library.charts, 7, 200);
    expect(session.questions.length).toBeGreaterThan(20);
    expect(session.questions.some((q) => !status.charts[q.chartId].ready)).toBe(false);
  });

  it('holds back a single chart when the review flips its flag', () => {
    const held = structuredClone(status);
    held.charts[id('BTN-vs-CO-facing-open')].ready = false;
    const lib = createVsRaiseLibrary(dataset, held);
    expect(getVsRaiseChart(lib, id('BTN-vs-CO-facing-open'))).toBeUndefined();
    expect(listVsRaiseCharts(lib)).toHaveLength(28);
  });

  it('shows the all-in charts once the status file says they are ready', () => {
    const opened = structuredClone(status);
    opened.charts[allin].ready = true;
    expect(getVsRaiseChart(createVsRaiseLibrary(dataset, opened), allin)?.situation).toBe('facing-4bet-allin');
  });
});
