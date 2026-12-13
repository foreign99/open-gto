import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import data from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import statusFile from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { createVsRaiseLibrary, getVsRaiseCell } from '../src/lib/vs-raise';
import {
  actionForKey,
  cellAccessibleName,
  cellFills,
  chartsForSetup,
  detailRows,
  settlePick,
  settleSetup,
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
  it('keeps a seat that still exists and otherwise takes the first', () => {
    expect(settlePick(library, { situation: 'facing-3bet', hero: 'HJ', villain: 'BTN' })).toEqual({ situation: 'facing-3bet', hero: 'HJ', villain: 'BTN' });
    expect(settlePick(library, { situation: 'facing-3bet', hero: 'BTN', villain: 'HJ' })).toEqual({ situation: 'facing-3bet', hero: 'BTN', villain: 'SB' });
    expect(settlePick(library, { situation: 'facing-3bet', hero: 'BB' })).toEqual({ situation: 'facing-3bet', hero: 'UTG', villain: 'HJ' });
    expect(settlePick(library, { situation: 'facing-open', hero: 'BB', villain: 'SB' })?.villain).toBe('SB');
    expect(settlePick(library, { situation: 'facing-open', hero: 'SB', villain: 'BB' })?.villain).toBe('UTG');
  });

  it('turns seats with no chart back to all', () => {
    expect(settleSetup(library, { situation: 'facing-3bet', hero: 'BB', villain: 'SB' })).toEqual({ situation: 'facing-3bet', hero: 'all', villain: 'SB' });
    expect(settleSetup(library, { situation: 'facing-3bet', hero: 'BTN', villain: 'CO' })).toEqual({ situation: 'facing-3bet', hero: 'BTN', villain: 'all' });
    expect(villainOptions(library, 'facing-3bet', 'all')).toEqual(['HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(chartsForSetup(library, { situation: 'facing-open', hero: 'all', villain: 'all' })).toHaveLength(15);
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
    expect(resolveHash('#/learn/raise', null)).toEqual({ path: '/learn', param: 'raise' });
    expect(resolveHash('#/practice/raise/cash-100bb-6max-BTN-vs-CO-facing-open-2.5', null).param).toBe('raise/cash-100bb-6max-BTN-vs-CO-facing-open-2.5');
    expect(resolveHash('#/learn/raise/a b!', null)).toMatchObject({ path: '/learn', param: 'raise', redirectTo: '/learn' });
    expect(parseVsRaiseParam(vsRaiseParam('x'))).toEqual({ isVsRaise: true, chartId: 'x' });
    expect(parseVsRaiseParam(undefined).isVsRaise).toBe(false);
  });
});
