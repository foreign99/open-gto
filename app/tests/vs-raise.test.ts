import type { VsRaiseChart, VsRaiseDataset, VsRaiseSituation, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { VS_RAISE_SITUATIONS } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import statusFile from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import {
  createVsRaiseLibrary,
  findVsRaiseChart,
  getVsRaiseCell,
  getVsRaiseChart,
  heldVsRaiseReasons,
  heroSeatsFor,
  isVsRaiseChartReady,
  listVsRaiseCharts,
  loadVsRaiseLibrary,
  situationsWithCharts,
  villainSeatsFor,
  vsRaiseLegend,
  vsRaiseNotes,
  vsRaiseReviewNote,
} from '../src/lib/vs-raise';
import { MARKED_REVIEW_NOTE } from '../src/lib/vs-raise-labels';
import { buildVsRaiseSession } from '../src/lib/vs-raise-drill';

const dataset = data as unknown as VsRaiseDataset;
const status = statusFile as unknown as VsRaiseStatusFile;
const library = createVsRaiseLibrary(dataset, status);
const readyIds = dataset.charts.filter((c) => status.charts[c.id].ready).map((c) => c.id);
const heldCharts = dataset.charts.filter((c) => !status.charts[c.id].ready);
const readyOf = (situation: VsRaiseSituation): VsRaiseChart[] => library.charts.filter((c) => c.situation === situation);
/** A ready chart of a kind, or a failure that says which kind the data lacks. */
function firstReady(situation: VsRaiseSituation): VsRaiseChart {
  const chart = readyOf(situation)[0];
  if (!chart) throw new Error(`the data has no ready ${situation} chart`);
  return chart;
}

describe('listing charts', () => {
  it('lists exactly the charts the status file marks ready, in file order', () => {
    expect(listVsRaiseCharts(library).map((c) => c.id)).toEqual(readyIds);
  });

  it('lists the situations that have a ready chart, in the order the betting goes', () => {
    const expected = VS_RAISE_SITUATIONS.filter((situation) => readyOf(situation).length > 0);
    expect(situationsWithCharts(library)).toEqual(expected);
  });

  it('knows all five situations', () => {
    expect([...VS_RAISE_SITUATIONS]).toEqual(['facing-open', 'facing-3bet', 'facing-4bet', 'facing-4bet-allin', 'facing-5bet-allin']);
  });

  it('filters by seat and villain seat, in table order', () => {
    for (const situation of situationsWithCharts(library)) {
      const charts = readyOf(situation);
      const heroes = heroSeatsFor(library, situation);
      expect(new Set(heroes)).toEqual(new Set(charts.map((c) => c.heroSeat)));
      const order = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
      expect([...heroes].sort((a, b) => order.indexOf(a) - order.indexOf(b))).toEqual(heroes);
      for (const hero of heroes) {
        const villains = villainSeatsFor(library, situation, hero);
        expect(new Set(villains)).toEqual(new Set(charts.filter((c) => c.heroSeat === hero).map((c) => c.villainSeat)));
        for (const villain of villains) expect(findVsRaiseChart(library, situation, hero, villain)?.situation).toBe(situation);
      }
    }
    expect(findVsRaiseChart(library, 'facing-open', 'SB', 'BB')).toBeUndefined();
  });

  it('loads the same set through the lazy loader', async () => {
    const loaded = await loadVsRaiseLibrary();
    expect(loaded.charts.map((c) => c.id)).toEqual(library.charts.map((c) => c.id));
  });
});

describe('cells', () => {
  it('give shares that follow the chart actions, a weight, a gap and a most frequent action', () => {
    const chart = firstReady('facing-open');
    const hand = Object.keys(chart.hands).find((h) => getVsRaiseCell(chart, h)?.inRange);
    const cell = getVsRaiseCell(chart, hand!)!;
    expect(Object.keys(cell.shares ?? {}).sort()).toEqual([...chart.actions].sort());
    expect(chart.actions).toContain(cell.mostFrequent);
    expect(cell.weight).toBeGreaterThan(0);
    expect(cell.combos).toBeGreaterThan(0);
    expect(cell.gapBb).not.toBeNull();
  });

  it('tell a hand the solve did not store from a hand that folds', () => {
    const chart = firstReady('facing-3bet');
    const notStored = Object.keys(chart.hands).find((h) => !chart.hands[h].inRange);
    if (notStored) expect(getVsRaiseCell(chart, notStored)).toMatchObject({ inRange: false, weight: 0, shares: null, isClose: false });
    const folds = Object.keys(chart.hands).find((h) => chart.hands[h].inRange && chart.hands[h].fold === 100 && chart.hands[h].heroWeight >= 0.05);
    if (folds) expect(getVsRaiseCell(chart, folds)).toMatchObject({ inRange: true, mostFrequent: 'fold' });
  });

  it('treats a stored hand under 0.05 weight as out of range', () => {
    const rare = library.charts
      .flatMap((chart) => Object.keys(chart.hands).map((hand) => ({ chart, hand })))
      .find(({ chart, hand }) => chart.hands[hand].inRange && chart.hands[hand].heroWeight < 0.05);
    expect(rare, 'the data has a stored hand under 0.05 weight').toBeDefined();
    const cell = getVsRaiseCell(rare!.chart, rare!.hand)!;
    expect(cell.inRange).toBe(false);
    expect(cell.shares).not.toBeNull();
  });
});

describe('legend', () => {
  it('names an action only when an in-range hand takes it, and ends with the gray and close lines', () => {
    for (const chart of library.charts) {
      const keys = vsRaiseLegend(chart).map((e) => e.key);
      for (const key of keys.filter((k) => k !== 'not-in-range' && k !== 'close')) expect(chart.actions).toContain(key);
      expect(keys.filter((k) => k === 'not-in-range').length).toBeLessThanOrEqual(1);
      if (keys.includes('close')) expect(keys[keys.length - 1]).toBe('close');
    }
  });

  it('labels the all-in and the call from the chart', () => {
    const chart = firstReady('facing-4bet');
    const entries = vsRaiseLegend(chart);
    expect(entries.find((e) => e.key === 'call')?.label).toBe(chart.callLabel);
    if (chart.totals.allin) expect(entries.find((e) => e.key === 'allin')?.label).toBe(chart.allinLabel);
  });
});

describe('notes come from the status file', () => {
  it('resolves note keys to text, in order', () => {
    for (const chart of library.charts) {
      const expected = status.charts[chart.id].notes.map((key) => status.noteTexts[key]);
      expect(vsRaiseNotes(library, chart.id)).toEqual(expected);
    }
  });

  it('changes when the status file changes, with no code change', () => {
    const chart = library.charts[0];
    const edited = structuredClone(status);
    edited.noteTexts.general = 'Reviewed text.';
    edited.charts[chart.id].notes = ['general'];
    expect(vsRaiseNotes(createVsRaiseLibrary(dataset, edited), chart.id)).toEqual(['Reviewed text.']);
  });
});

describe('the review mark', () => {
  it('is carried by a ready chart whose status says in-review, with the status text', () => {
    const chart = library.charts[0];
    const marked = structuredClone(status);
    marked.charts[chart.id].reviewMark = 'in-review';
    marked.noteTexts.inReview = 'This chart differs from published ranges on a total.';
    const lib = createVsRaiseLibrary(dataset, marked);
    expect(vsRaiseReviewNote(lib, chart.id)).toBe('This chart differs from published ranges on a total.');
    expect(vsRaiseReviewNote(lib, library.charts[1].id)).toBeUndefined();
  });

  it('falls back to a short note when the status has no inReview text', () => {
    const chart = library.charts[0];
    const marked = structuredClone(status);
    delete marked.noteTexts.inReview;
    marked.charts[chart.id].reviewMark = 'in-review';
    expect(vsRaiseReviewNote(createVsRaiseLibrary(dataset, marked), chart.id)).toBe(MARKED_REVIEW_NOTE);
  });

  it('is absent from every chart when the status has no mark', () => {
    const plain = structuredClone(status);
    for (const entry of Object.values(plain.charts)) delete entry.reviewMark;
    expect(createVsRaiseLibrary(dataset, plain).reviewNotes.size).toBe(0);
  });

  it('never shows on a held chart', () => {
    const held = heldCharts[0];
    if (!held) return;
    const marked = structuredClone(status);
    marked.charts[held.id].reviewMark = 'in-review';
    expect(vsRaiseReviewNote(createVsRaiseLibrary(dataset, marked), held.id)).toBeUndefined();
  });
});

/** Mirrors the nine-player placeholder guard tests: the flag decides, and every way in is closed. */
describe('not-ready guard', () => {
  it('reads the ready flag from the status file', () => {
    for (const chart of dataset.charts) expect(isVsRaiseChartReady(status, chart.id)).toBe(status.charts[chart.id].ready);
    expect(isVsRaiseChartReady(status, 'no-such-chart')).toBe(false);
  });

  it('never lists a chart that is not ready', () => {
    expect(library.charts.some((c) => !status.charts[c.id].ready)).toBe(false);
  });

  it('never opens a held chart by its id or its seats, as an address would', () => {
    expect(heldCharts.length, 'the data has held charts').toBeGreaterThan(0);
    for (const chart of heldCharts) {
      expect(getVsRaiseChart(library, chart.id)).toBeUndefined();
      expect(findVsRaiseChart(library, chart.situation, chart.heroSeat, chart.villainSeat)).toBeUndefined();
      expect(vsRaiseNotes(library, chart.id)).toEqual([]);
    }
  });

  it('gives a held chart its reason and nothing else', () => {
    const reasons = heldVsRaiseReasons(dataset, status);
    expect([...reasons.keys()].sort()).toEqual(heldCharts.map((c) => c.id).sort());
  });

  it('holds back a chart the moment its flag flips, in every list', () => {
    const chart = library.charts.find((c) => c.situation === 'facing-3bet')!;
    const edited = structuredClone(status);
    edited.charts[chart.id].ready = false;
    const lib = createVsRaiseLibrary(dataset, edited);
    expect(getVsRaiseChart(lib, chart.id)).toBeUndefined();
    expect(findVsRaiseChart(lib, 'facing-3bet', chart.heroSeat, chart.villainSeat)).toBeUndefined();
    expect(listVsRaiseCharts(lib, { heroSeat: chart.heroSeat, villainSeat: chart.villainSeat, situation: 'facing-3bet' })).toEqual([]);
    expect(villainSeatsFor(lib, 'facing-3bet', chart.heroSeat)).not.toContain(chart.villainSeat);
    expect(listVsRaiseCharts(lib)).toHaveLength(library.charts.length - 1);
  });

  it('never deals a chart that is not ready', () => {
    const session = buildVsRaiseSession(library.charts, 7, 200);
    expect(session.questions.length).toBeGreaterThan(20);
    expect(session.questions.some((q) => !status.charts[q.chartId].ready)).toBe(false);
  });

  it('shows a held chart once the status file says it is ready', () => {
    const held = heldCharts[0];
    const opened = structuredClone(status);
    opened.charts[held.id].ready = true;
    delete opened.charts[held.id].heldNote;
    expect(getVsRaiseChart(createVsRaiseLibrary(dataset, opened), held.id)?.situation).toBe(held.situation);
  });
});
