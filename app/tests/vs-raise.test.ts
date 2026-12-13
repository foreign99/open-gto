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
/** The three-bet charts the r09 status file marks ready (all 15), in file order. */
const READY_3BET = [
  'UTG-vs-HJ-facing-3bet',
  'UTG-vs-CO-facing-3bet',
  'UTG-vs-BTN-facing-3bet',
  'UTG-vs-SB-facing-3bet',
  'UTG-vs-BB-facing-3bet',
  'HJ-vs-CO-facing-3bet',
  'HJ-vs-BTN-facing-3bet',
  'HJ-vs-SB-facing-3bet',
  'HJ-vs-BB-facing-3bet',
  'CO-vs-BTN-facing-3bet',
  'CO-vs-SB-facing-3bet',
  'CO-vs-BB-facing-3bet',
  'BTN-vs-SB-facing-3bet',
  'BTN-vs-BB-facing-3bet',
  'SB-vs-BB-facing-3bet',
];

describe('listing charts', () => {
  it('lists the 30 ready charts: 15 facing an open and 15 facing a three-bet', () => {
    expect(listVsRaiseCharts(library)).toHaveLength(30);
    expect(listVsRaiseCharts(library, { situation: 'facing-open' })).toHaveLength(15);
    expect(listVsRaiseCharts(library, { situation: 'facing-3bet' }).map((c) => c.id)).toEqual(READY_3BET.map(id));
    expect(situationsWithCharts(library)).toEqual(['facing-open', 'facing-3bet']);
  });

  it('filters by seat and villain seat, in table order', () => {
    expect(heroSeatsFor(library, 'facing-open')).toEqual(['HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(villainSeatsFor(library, 'facing-open', 'BB')).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB']);
    expect(heroSeatsFor(library, 'facing-3bet')).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB']);
    expect(villainSeatsFor(library, 'facing-3bet', 'BTN')).toEqual(['SB', 'BB']);
    expect(villainSeatsFor(library, 'facing-3bet', 'UTG')).toEqual(['HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(villainSeatsFor(library, 'facing-3bet', 'BB')).toEqual([]);
    expect(findVsRaiseChart(library, 'facing-open', 'BTN', 'CO')?.id).toBe(id('BTN-vs-CO-facing-open'));
    expect(findVsRaiseChart(library, 'facing-open', 'BB', 'SB')?.id).toBe(id('BB-vs-SB-facing-open'));
    expect(findVsRaiseChart(library, 'facing-open', 'SB', 'BB')).toBeUndefined();
  });

  it('loads the same set through the lazy loader', async () => {
    const loaded = await loadVsRaiseLibrary();
    expect(loaded.charts.map((c) => c.id)).toEqual(library.charts.map((c) => c.id));
  });
});

describe('cells', () => {
  const btn = getVsRaiseChart(library, id('BTN-vs-CO-facing-open'))!;
  const btnVsBb = getVsRaiseChart(library, id('BTN-vs-BB-facing-3bet'))!;

  it('give shares, weight, gap, close flag and the most frequent action', () => {
    const cell = getVsRaiseCell(btn, 'A9s')!;
    expect(cell).toMatchObject({ hand: 'A9s', combos: 4, weight: 1, inRange: true, isClose: true, best: 'call', mostFrequent: 'raise' });
    expect(cell.shares).toEqual({ fold: 0, call: 22.1, raise: 77.9, allin: 0 });
    expect(cell.gapBb).toBe(0.0088);
  });

  it('tell a hand the opener never opened from a hand that folds', () => {
    const notOpened = getVsRaiseCell(btnVsBb, 'J2s')!;
    expect(notOpened).toMatchObject({ inRange: false, weight: 0, shares: null, isClose: false });
    const folds = getVsRaiseCell(btnVsBb, 'Q6s')!;
    expect(folds).toMatchObject({ inRange: true, mostFrequent: 'fold' });
    expect(folds.shares?.fold).toBe(100);
  });

  it('treats a stored hand under 0.05 weight as out of range', () => {
    const rare = getVsRaiseCell(btnVsBb, 'Q2s')!;
    expect(rare.weight).toBeLessThan(0.05);
    expect(rare.inRange).toBe(false);
    expect(rare.shares).not.toBeNull();
  });
});

describe('legend', () => {
  it('lists the actions the chart takes, the gray cells and the close mark', () => {
    const btnVsBb = getVsRaiseChart(library, id('BTN-vs-BB-facing-3bet'))!;
    expect(vsRaiseLegend(btnVsBb).map((e) => e.key)).toEqual(['fold', 'call', 'raise', 'allin', 'not-in-range', 'close']);
    expect(vsRaiseLegend(btnVsBb).find((e) => e.key === 'allin')?.label).toBe('All-in 100bb');
    expect(vsRaiseLegend(btnVsBb).find((e) => e.key === 'raise')?.label).toBe('Four-bet to 25bb');
  });

  it('has no gray line facing an open, where every hand is in range', () => {
    const btn = getVsRaiseChart(library, id('BTN-vs-CO-facing-open'))!;
    expect(vsRaiseLegend(btn).map((e) => e.key)).toEqual(['fold', 'call', 'raise', 'close']);
  });
});

describe('notes come from the status file', () => {
  it('resolves note keys to text, in order', () => {
    expect(vsRaiseNotes(library, id('BTN-vs-UTG-facing-open'))).toEqual([
      status.noteTexts.general,
      status.noteTexts.measured,
      status.noteTexts.facingOpenSplit,
    ]);
    expect(vsRaiseNotes(library, id('SB-vs-UTG-facing-open'))).toEqual([
      status.noteTexts.general,
      status.noteTexts.measured,
      status.noteTexts.facingOpenSplit,
      status.noteTexts.smallBlind,
    ]);
    expect(vsRaiseNotes(library, id('UTG-vs-HJ-facing-3bet'))).toEqual([
      status.noteTexts.general,
      status.noteTexts.measured,
      status.noteTexts.allinFourBet,
      status.noteTexts.wheelAcesUtgHjThreeBet,
    ]);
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

  it('has every three-bet chart ready in this status file', () => {
    expect(dataset.charts.filter((c) => c.situation === 'facing-3bet' && !READY_3BET.map(id).includes(c.id))).toEqual([]);
  });

  it('keeps held three-bet charts out of every way in', () => {
    const edited = structuredClone(status);
    const heldIds = [id('UTG-vs-BB-facing-3bet'), id('HJ-vs-BB-facing-3bet')];
    for (const chartId of heldIds) edited.charts[chartId].ready = false;
    const lib = createVsRaiseLibrary(dataset, edited);
    for (const chart of dataset.charts.filter((c) => heldIds.includes(c.id))) {
      expect(isVsRaiseChartReady(edited, chart.id)).toBe(false);
      expect(getVsRaiseChart(lib, chart.id)).toBeUndefined();
      expect(findVsRaiseChart(lib, 'facing-3bet', chart.heroSeat, chart.villainSeat)).toBeUndefined();
      expect(listVsRaiseCharts(lib, { heroSeat: chart.heroSeat, villainSeat: chart.villainSeat, situation: 'facing-3bet' })).toEqual([]);
    }
    expect(villainSeatsFor(lib, 'facing-3bet', 'UTG')).toEqual(['HJ', 'CO', 'BTN', 'SB']);
    expect(villainSeatsFor(lib, 'facing-3bet', 'HJ')).toEqual(['CO', 'BTN', 'SB']);
  });

  it('never deals a chart that is not ready', () => {
    const session = buildVsRaiseSession(library.charts, 7, 200);
    expect(session.questions.length).toBeGreaterThan(20);
    expect(session.questions.some((q) => !status.charts[q.chartId].ready)).toBe(false);
    expect(new Set(session.questions.map((q) => q.chartId)).size).toBe(30);
  });

  it('holds back a single chart when the review flips its flag', () => {
    const held = structuredClone(status);
    held.charts[id('BTN-vs-CO-facing-open')].ready = false;
    const lib = createVsRaiseLibrary(dataset, held);
    expect(getVsRaiseChart(lib, id('BTN-vs-CO-facing-open'))).toBeUndefined();
    expect(listVsRaiseCharts(lib)).toHaveLength(29);
  });

  it('shows the all-in charts once the status file says they are ready', () => {
    const opened = structuredClone(status);
    opened.charts[allin].ready = true;
    expect(getVsRaiseChart(createVsRaiseLibrary(dataset, opened), allin)?.situation).toBe('facing-4bet-allin');
  });
});
