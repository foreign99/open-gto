import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import statusFile from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { createVsRaiseLibrary, getVsRaiseCell, heroSeatsFor, situationsWithCharts, villainSeatsFor } from '../src/lib/vs-raise';
import {
  actionForKey,
  cellAccessibleName,
  cellFills,
  chartsForSetup,
  detailRows,
  settlePick,
  settleSetup,
  SITUATION_CHOICE_LABEL,
  shortActionName,
  totalRows,
  villainOptions,
} from '../src/lib/vs-raise-view';
import { parseVsRaiseParam, resolveHash, vsRaiseParam } from '../src/shell/routes';

const library = createVsRaiseLibrary(data as unknown as VsRaiseDataset, statusFile as unknown as VsRaiseStatusFile);
const open = library.charts.find((c) => c.situation === 'facing-open')!;
const reraise = library.charts.find((c) => c.situation === 'facing-3bet')!;

describe('cell fills', () => {
  it('splits a mixed hand in the fixed order and fills the cell exactly', () => {
    const hand = Object.keys(open.hands).find((h) => {
      const cell = getVsRaiseCell(open, h)!;
      return cell.inRange && cellFills(open, cell).length >= 2;
    })!;
    const fills = cellFills(open, getVsRaiseCell(open, hand)!);
    const order = ['fold', 'call', 'raise', 'allin'];
    expect(fills.map((f) => order.indexOf(f.action))).toEqual([...fills.map((f) => order.indexOf(f.action))].sort());
    expect(fills.reduce((s, f) => s + f.widthPct, 0)).toBeCloseTo(100, 6);
  });

  it('gives no fills to a gray cell', () => {
    const gray = Object.keys(reraise.hands).find((h) => !getVsRaiseCell(reraise, h)!.inRange)!;
    expect(cellFills(reraise, getVsRaiseCell(reraise, gray)!)).toEqual([]);
  });
});

describe('names and rows', () => {
  it('names the raise from the chart label', () => {
    expect(shortActionName(open, 'raise')).toBe('three-bet');
    expect(shortActionName(reraise, 'raise')).toBe('four-bet');
    expect(shortActionName(open, 'allin')).toBe('all-in');
  });

  it('reads the hand and its shares, biggest first', () => {
    const cell = getVsRaiseCell(open, 'AA')!;
    expect(cellAccessibleName(open, cell)).toMatch(/^Pair of Aces: /);
    const gray = Object.keys(reraise.hands).find((h) => !getVsRaiseCell(reraise, h)!.inRange)!;
    expect(cellAccessibleName(reraise, getVsRaiseCell(reraise, gray)!)).toMatch(/not in your range here$/);
  });

  it('lists every offered action in the detail, zero shares included', () => {
    const rows = detailRows(open, getVsRaiseCell(open, 'AA')!);
    expect(rows.map((r) => r.action)).toEqual(['fold', 'call', 'raise', 'allin']);
  });

  it('totals leave out an action the range never takes', () => {
    expect(totalRows(open).map((r) => r.action)).not.toContain('allin');
  });
});

describe('pickers', () => {
  const situations = situationsWithCharts(library);

  it('keeps a seat that still exists and otherwise takes the first', () => {
    for (const situation of situations) {
      const chart = library.charts.find((c) => c.situation === situation)!;
      const own = { situation, hero: chart.heroSeat, villain: chart.villainSeat };
      expect(settlePick(library, own)).toEqual(own);
      const first = settlePick(library, { situation });
      expect(first?.hero).toBe(heroSeatsFor(library, situation)[0]);
      expect(first?.villain).toBe(villainSeatsFor(library, situation, first!.hero)[0]);
    }
  });

  it('takes the first villain when the villain asked for has no chart for this hero', () => {
    for (const situation of situations) {
      const hero = heroSeatsFor(library, situation)[0];
      const villains = villainSeatsFor(library, situation, hero);
      const missing = (['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'] as const).find((seat) => !villains.includes(seat) && seat !== hero);
      if (missing) expect(settlePick(library, { situation, hero, villain: missing })?.villain).toBe(villains[0]);
    }
  });

  it('turns seats with no chart back to all', () => {
    for (const situation of situations) {
      const heroes = heroSeatsFor(library, situation);
      const noChart = (['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'] as const).find((seat) => !heroes.includes(seat));
      if (noChart) expect(settleSetup(library, { situation, hero: noChart, villain: 'all' }).hero).toBe('all');
      const all = villainOptions(library, situation, 'all');
      expect(new Set(all)).toEqual(new Set(library.charts.filter((c) => c.situation === situation).map((c) => c.villainSeat)));
      expect(chartsForSetup(library, { situation, hero: 'all', villain: 'all' })).toHaveLength(library.charts.filter((c) => c.situation === situation).length);
    }
  });

  it('names every one of the five situations on the picker, each differently', () => {
    expect(Object.keys(SITUATION_CHOICE_LABEL)).toEqual(['facing-open', 'facing-3bet', 'facing-4bet', 'facing-4bet-allin', 'facing-5bet-allin']);
    expect(new Set(Object.values(SITUATION_CHOICE_LABEL)).size).toBe(5);
  });
});

describe('answer keys and addresses', () => {
  it('keeps F and R and adds C and A, only for offered actions', () => {
    expect(actionForKey('f', ['fold', 'call'])).toBe('fold');
    expect(actionForKey('c', ['fold', 'call'])).toBe('call');
    expect(actionForKey('r', ['fold', 'call'])).toBeNull();
    expect(actionForKey('a', ['fold', 'call', 'raise', 'allin'])).toBe('allin');
  });

  it('routes the raise screens and bad ids', () => {
    expect(resolveHash('#/learn/raise')).toEqual({ path: '/learn', param: 'raise' });
    expect(resolveHash('#/practice/raise/cash-100bb-6max-BTN-vs-CO-facing-open-2.5').param).toBe('raise/cash-100bb-6max-BTN-vs-CO-facing-open-2.5');
    expect(resolveHash('#/learn/raise/a b!')).toMatchObject({ path: '/learn', param: 'raise', redirectTo: '/learn' });
    expect(parseVsRaiseParam(vsRaiseParam('x'))).toEqual({ isVsRaise: true, chartId: 'x' });
    expect(parseVsRaiseParam(undefined).isVsRaise).toBe(false);
  });
});
