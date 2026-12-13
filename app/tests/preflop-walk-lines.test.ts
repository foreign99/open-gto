/**
 * Every line the preflop library can reach, checked against the chart data: who acts, which chart
 * that seat reads, the sizes in the heading and chips, and the shares on the buttons. The walk
 * follows each enabled button from the start at every table and raise size.
 */
import { getSeatsForFormat, type PreflopChart, type PreflopDataset } from '@schema/preflop.types';
import type { VsRaiseChart, VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import open6 from '../src/data/preflop/cash-6max-100bb.json';
import open9 from '../src/data/preflop/cash-9max-100bb.json';
import raiseData from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import raiseStatus from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { openingPercentage } from '../src/lib/preflop';
import { walkLine, type WalkAction, type WalkSource, type WalkState } from '../src/lib/preflop-walk';
import { createVsRaiseLibrary, heldVsRaiseReasons } from '../src/lib/vs-raise';
import { actionLabel } from '../src/lib/vs-raise-labels';

const dataset = raiseData as unknown as VsRaiseDataset;
const status = raiseStatus as unknown as VsRaiseStatusFile;
const library = createVsRaiseLibrary(dataset, status);
const held = heldVsRaiseReasons(dataset, status);

const sources: WalkSource[] = [
  ...[2, 2.5, 3].map((openSizeBb) => ({ format: '6max' as const, openSizeBb, opening: open6 as unknown as PreflopDataset, vsRaise: library, held })),
  { format: '9max', openSizeBb: 2.5, opening: open9 as unknown as PreflopDataset, vsRaise: null, held: new Map() },
];

interface Visit {
  src: WalkSource;
  line: WalkAction[];
  state: WalkState;
}

function walkAll(src: WalkSource): Visit[] {
  const visits: Visit[] = [];
  const visit = (line: WalkAction[]) => {
    const state = walkLine(src, line);
    visits.push({ src, line, state });
    for (const option of state.options.filter((o) => o.enabled)) visit([...line, option.action]);
  };
  visit([]);
  return visits;
}

const visits = sources.flatMap(walkAll);
const chips = (state: WalkState) => state.chips.filter((chip) => chip.actionIndex !== null);

function checkOpen({ src, state }: Visit, chart: PreflopChart) {
  const seats = getSeatsForFormat(src.format);
  expect(chart.openSizeBb ?? src.openSizeBb).toBe(src.openSizeBb);
  expect(chips(state).map((c) => [c.seat, c.text])).toEqual(seats.slice(0, seats.indexOf(state.seat!)).map((s) => [s, 'folded']));
  const raise = openingPercentage(chart);
  expect(state.options.map((o) => [o.action, o.label, o.pct])).toEqual([
    ['fold', 'Fold', 100 - raise],
    ['raise', chart.raiseLabel, raise],
  ]);
}

function checkVsRaise({ state }: Visit, chart: VsRaiseChart) {
  const opener = chart.sizes.openerSeat;
  const openChip = state.chips.find((c) => c.seat === opener && c.text.startsWith('raised to'));
  expect(openChip?.text).toBe(`raised to ${chart.sizes.openToBb}bb`);
  expect(state.heading).toContain(`raised to ${chart.sizes.openToBb}bb`);
  if (chart.situation === 'facing-open') {
    expect([chart.heroSeat, chart.villainSeat]).toEqual([state.seat, opener]);
    const after = state.chips.slice(state.chips.indexOf(openChip!) + 1);
    expect(after.every((c) => c.text === 'folded')).toBe(true);
  } else {
    expect(chart.situation).toBe('facing-3bet');
    expect(chart.heroSeat).toBe(state.seat);
    expect(chips(state).at(-1)).toMatchObject({ seat: chart.villainSeat, text: `re-raised to ${chart.sizes.threeBetToBb}bb` });
    expect(state.heading).toContain(`re-raised to ${chart.sizes.threeBetToBb}bb`);
  }
  const offered = chart.actions.filter((a) => (chart.totals[a] ?? 0) >= 0.05);
  expect(state.options.map((o) => [o.action, o.label, o.pct])).toEqual(offered.map((a) => [a, actionLabel(chart, a), chart.totals[a]]));
  const sum = state.options.reduce((total, o) => total + (o.pct ?? 0), 0);
  expect(Math.abs(sum - 100)).toBeLessThan(0.1);
}

describe('every reachable line', () => {
  it('visits the expected number of points', () => {
    // Charts: 23 opening charts over the four tables and the 30 ready facing-a-raise charts.
    // Held: the all-in after each of the 15 ready three-bet charts except the button against the
    // big blind, where the all-in takes under 0.05% of the range and is not offered.
    const count = (status: WalkState['status']) => visits.filter((v) => v.state.status === status).length;
    expect(visits.length).toBe(111);
    expect([count('chart'), count('held'), count('no-chart'), count('ended'), count('not-solved')]).toEqual([53, 14, 0, 44, 0]);
  });

  it.each(visits.map((v) => [`${v.src.format} ${v.src.openSizeBb}bb [${v.line.join(',')}]`, v] as const))('%s', (_name, v) => {
    const { state, line } = v;
    expect(state.actions).toEqual(line);
    expect(chips(state)).toHaveLength(line.length);
    expect(state.heading).not.toMatch(/[–—]|--/);
    for (const option of state.options.filter((o) => !o.enabled)) expect(option.reason).toMatch(/^Not solved yet\. /);
    if (state.status === 'chart') {
      expect(state.chart!.chart.heroSeat.toUpperCase()).toBe(state.seat);
      if (state.chart!.kind === 'open') checkOpen(v, state.chart!.chart);
      else checkVsRaise(v, state.chart!.chart);
    }
    if (state.status === 'held') {
      expect(state.detail).toBeTruthy();
      expect(state.heading).toMatch(/re-raised to \d+(\.\d+)?bb/);
    }
  });

  it('reaches every ready facing-a-raise chart', () => {
    const reached = new Set(visits.flatMap((v) => (v.state.chart?.kind === 'vs-raise' ? [v.state.chart.chart.id] : [])));
    expect([...reached].sort()).toEqual(library.charts.map((c) => c.id).sort());
  });

  it('reaches every held chart whose line passes through ready charts, each with its own reason', () => {
    // A held all-in chart is reached only when the three-bet chart before it offers the all-in.
    const readyThreeBet = new Set(
      library.charts.filter((c) => c.situation === 'facing-3bet' && (c.totals.allin ?? 0) >= 0.05).map((c) => `${c.heroSeat}-${c.villainSeat}`),
    );
    const expected = dataset.charts.filter((c) => {
      if (!held.has(c.id)) return false;
      return c.situation === 'facing-3bet' || readyThreeBet.has(`${c.villainSeat}-${c.heroSeat}`);
    });
    const reachedHeld = visits.filter((v) => v.state.status === 'held');
    expect(reachedHeld).toHaveLength(expected.length);
    for (const chart of expected) expect(reachedHeld.map((v) => v.state.detail)).toContain(held.get(chart.id));
  });
});
