import { clearFoldHands, clearRaiseHands, closeHands, mixedHands } from '@schema/chart-hands';
import type { HandFrequencies } from '@schema/preflop.types';
import { describe, expect, it } from 'vitest';
import cash6 from '../src/data/preflop/cash-6max-100bb.json';
import { drawReadHand, gridSeat, handReadout, isClearHand, isHandOfKind, kindNote, nameKindOf, namedHands } from '../src/lib/lesson-grid';

type Chart = { heroSeat: string; situation: string; openSizeBb: number; hands: Record<string, HandFrequencies> };
const charts = (cash6 as unknown as { charts: Chart[] }).charts;
const hands = (seat: string) => charts.find((c) => c.situation === 'open' && c.heroSeat === seat && c.openSizeBb === 2.5)!.hands;

const raise = (pct: number, close = false): HandFrequencies => ({ raise: pct, call: 0, fold: 100 - pct, ...(close ? { close: true } : {}) });

describe('which seat a grid draws', () => {
  it('uses a named seat as written', () => {
    expect(gridSeat({ seat: 'UTG' }, '6max', 'BTN')).toBe('UTG');
  });
  it('uses the Learn seat for "player", when the table size has it', () => {
    expect(gridSeat({ seat: 'player' }, '6max', 'BTN')).toBe('BTN');
    expect(gridSeat({ seat: 'player' }, '9max', 'LJ')).toBe('LJ');
  });
  it('falls back to the cutoff for a seat the table size does not have, or none', () => {
    expect(gridSeat({ seat: 'player' }, '6max', 'LJ')).toBe('CO');
    expect(gridSeat({ seat: 'player' }, '6max', undefined)).toBe('CO');
  });
});

describe('hands of a kind', () => {
  it('reads pair, suited and offsuit from the name', () => {
    expect(['77', 'AKs', 'T9o'].map(nameKindOf)).toEqual(['pair', 'suited', 'offsuit']);
    expect(isHandOfKind('pair', '77', undefined)).toBe(true);
    expect(isHandOfKind('pair', 'AKs', undefined)).toBe(false);
    expect(isHandOfKind('suited', 'AKs', undefined)).toBe(true);
    expect(isHandOfKind('offsuit', 'AKs', undefined)).toBe(false);
  });
  it('reads mixed and close from the chart, and is false with no chart', () => {
    const chart = hands('CO');
    for (const hand of mixedHands(chart)) expect(isHandOfKind('mixed', hand, chart)).toBe(true);
    for (const hand of closeHands(chart)) expect(isHandOfKind('close', hand, chart)).toBe(true);
    expect(isHandOfKind('mixed', 'AA', chart)).toBe(false);
    expect(isHandOfKind('mixed', 'AA', undefined)).toBe(false);
    expect(isHandOfKind('close', 'AA', undefined)).toBe(false);
  });
  it('tells named hands from a kind', () => {
    expect(namedHands({ hands: ['AA', 'KK'] })).toEqual(['AA', 'KK']);
    expect(namedHands({ pick: 'pair' })).toBeNull();
  });
});

describe('notes and readouts', () => {
  it('says how often a mixed hand is raised and that a close hand is close', () => {
    expect(kindNote('mixed', 'Q7s', raise(62))).toBe('Q7s is raised 62% of the time.');
    expect(kindNote('close', 'K6s', raise(0, true))).toContain('close decision');
    expect(kindNote('pair', '77', raise(100))).toBeUndefined();
    expect(kindNote('mixed', 'Q7s', undefined)).toBeUndefined();
  });
  it('reads a tapped hand', () => {
    expect(handReadout('AKs', raise(100), true)).toBe('Ace King suited: Always raise.');
    expect(handReadout('Q7s', raise(40), true)).toContain('Sometimes raise (40%)');
    expect(handReadout('K6s', raise(0, true), true)).toContain('A close decision');
    expect(handReadout('K6s', raise(0, true), false)).not.toContain('close decision');
    expect(handReadout('AKs', undefined, false)).toBe('Ace King suited');
  });
});

describe('the hand a raise-or-fold question deals', () => {
  it('is always clear, on every seat, whichever way the dice fall', () => {
    for (const seat of ['UTG', 'HJ', 'CO', 'BTN', 'SB']) {
      const chart = hands(seat);
      for (let i = 0; i < 200; i += 1) {
        const deal = drawReadHand(chart, Math.random)!;
        expect(isClearHand(chart, deal.hand), `${seat} ${deal.hand}`).toBe(true);
        const list = deal.answer === 'raise' ? clearRaiseHands(chart) : clearFoldHands(chart);
        expect(list).toContain(deal.hand);
      }
    }
  });
  it('never deals a close or mixed hand', () => {
    const chart = hands('SB');
    const unclear = new Set([...closeHands(chart), ...mixedHands(chart)]);
    for (let i = 0; i < 300; i += 1) expect(unclear.has(drawReadHand(chart)!.hand)).toBe(false);
  });
  it('deals both answers, and cards that match the hand', () => {
    const chart = hands('CO');
    const answers = new Set<string>();
    for (let i = 0; i < 100; i += 1) {
      const { hand, faces, answer } = drawReadHand(chart)!;
      answers.add(answer);
      expect(faces.map((f) => f.rank).join('')).toBe(hand.slice(0, 2));
      if (hand.endsWith('s')) expect(faces[0].suit).toBe(faces[1].suit);
      else expect(faces[0].suit).not.toBe(faces[1].suit);
    }
    expect([...answers].sort()).toEqual(['fold', 'raise']);
  });
  it('refuses a chart with no clear raise or no clear fold', () => {
    expect(drawReadHand({ AA: raise(100) })).toBeNull();
    expect(drawReadHand({ 72: raise(0) } as never)).toBeNull();
    expect(drawReadHand({ AA: raise(100), '72o': raise(0), KK: raise(50, true) })).not.toBeNull();
    expect(isClearHand({ KK: raise(100, true), QQ: raise(50) }, 'KK')).toBe(false);
  });
});
