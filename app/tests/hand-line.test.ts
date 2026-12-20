/**
 * The cards of the line strip, the shortcuts of the Spots menu, the lines the tabs start on and
 * the figures on the action tiles. Every line is checked against the real charts.
 */
import type { PreflopDataset } from '@schema/preflop.types';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import open6 from '../src/data/preflop/cash-6max-100bb.json';
import open9 from '../src/data/preflop/cash-9max-100bb.json';
import raiseData from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import raiseStatus from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import {
  actionStats,
  exploreMatchup,
  facingOpenLine,
  facingThreeBetLine,
  firstToActLine,
  libraryStrip,
  lineForChart,
  lineForHeldChartId,
  signedBb,
  spotShortcuts,
  tilePercent,
  type StripItem,
} from '../src/lib/hand-line';
import { NOT_SOLVED_HINT, playHand, type PlayAction, type PlaySource } from '../src/lib/hand-play';
import { createVsRaiseLibrary, heldVsRaiseReasons, listVsRaiseCharts } from '../src/lib/vs-raise';
import { fullSource, fullSourceHolding, rawDataset } from './vs-raise-source';

const dataset = raiseData as unknown as VsRaiseDataset;
const status = raiseStatus as unknown as VsRaiseStatusFile;
const library = createVsRaiseLibrary(dataset, status);
const src: PlaySource = {
  format: '6max',
  openSizeBb: 2.5,
  opening: open6 as unknown as PreflopDataset,
  vsRaise: library,
  held: heldVsRaiseReasons(dataset, status),
};
const src9: PlaySource = { format: '9max', openSizeBb: 2.5, opening: open9 as unknown as PreflopDataset, vsRaise: null, held: new Map() };

const F: PlayAction = 'fold';
const R: PlayAction = 'raise';
const C: PlayAction = 'call';
const strip = (...actions: PlayAction[]): StripItem[] => libraryStrip(src, playHand(src, actions));
const nowCard = (items: StripItem[]) => items.find((i) => i.kind === 'step' && i.isNow);

describe('the strip', () => {
  it('starts with the seat to act and everyone else waiting', () => {
    const items = strip();
    expect(items.map((i) => i.id)).toEqual(['now', 'waiting']);
    const now = nowCard(items);
    expect(now?.kind === 'step' && now.seat).toBe('UTG');
    expect(now?.kind === 'step' && now.choices.map((c) => c.label)).toEqual(['Fold', 'Raise 2.5bb']);
    expect(items[1]).toMatchObject({ kind: 'slim', text: 'HJ, CO, BTN, SB, BB wait' });
  });

  it('collapses a run of folds to one slim card that steps back to the first fold', () => {
    const items = strip(F, F);
    expect(items[0]).toMatchObject({ kind: 'slim', text: 'UTG, HJ fold', id: 'back-0', backTo: true });
  });

  it('shows what a raise offered and which choice it took, with the stack before it', () => {
    const items = strip(F, F, R);
    const card = items.find((i) => i.id === 'back-2');
    expect(card).toMatchObject({ kind: 'step', seat: 'CO', stack: '100bb', isNow: false });
    expect(card?.kind === 'step' && card.choices.map((c) => [c.label, c.taken])).toEqual([
      ['Fold', false],
      ['Raise 2.5bb', true],
    ]);
  });

  it('lists the opener twice when a three-bet comes back to it, with the stack it has left', () => {
    const chart = listVsRaiseCharts(library, { situation: 'facing-3bet' })[0];
    const items = strip(...lineForChart(chart));
    const seats = items.filter((i) => i.kind === 'step').map((i) => (i.kind === 'step' ? `${i.seat}:${i.isNow}` : ''));
    expect(seats).toEqual([`${chart.heroSeat}:false`, `${chart.villainSeat}:false`, `${chart.heroSeat}:true`]);
    const now = nowCard(items);
    expect(now?.kind === 'step' && now.stack).toBe(`${100 - chart.sizes.openToBb}bb`);
    const labels = now?.kind === 'step' ? now.choices.map((c) => c.label) : [];
    expect(labels[0]).toBe('Fold');
    expect(labels[1]).toBe(`Call ${chart.sizes.toCallBb + chart.sizes.heroInvestedBb}bb`);
    expect(labels.at(-1)).toBe('All-in 100bb');
  });

  it('writes the sized four-bet as 4-bet and its size, and the all-in on the four-bet card', () => {
    const full = fullSource();
    const state = playHand(full, [F, F, R, R]);
    const now = nowCard(libraryStrip(full, state));
    const labels = now?.kind === 'step' ? now.choices.map((c) => c.label) : [];
    expect(labels.some((l) => /^4-bet \d/.test(l))).toBe(true);
    const after = nowCard(libraryStrip(full, playHand(full, [F, F, R, R, R])));
    expect(after?.kind === 'step' && after.seat).toBe('BTN');
    expect(after?.kind === 'step' && after.choices.map((c) => c.id)).toEqual(['fold', 'call', 'allin']);
    const five = nowCard(libraryStrip(full, playHand(full, [F, F, R, R, R, 'allin'])));
    expect(five?.kind === 'step' && five.seat).toBe('CO');
    expect(five?.kind === 'step' && five.choices.map((c) => c.id)).toEqual(['fold', 'call']);
  });

  it('keeps a choice with no chart, dimmed, with the reason', () => {
    const now = nowCard(strip(F, F, R, F, F, R, R));
    expect(now).toBeUndefined();
    const items = libraryStrip(src, playHand(src, [F, F, R, F, F]));
    const bb = nowCard(items);
    const dead = bb?.kind === 'step' ? bb.choices.filter((c) => c.disabled) : [];
    for (const choice of dead) expect(choice.hint).toBe(NOT_SOLVED_HINT);
  });

  it('ends on a slim card when the hand reaches the flop', () => {
    const items = strip(F, F, F, R, F, C);
    expect(items.at(-1)).toMatchObject({ kind: 'slim', text: 'To the flop' });
    expect(nowCard(items)).toBeUndefined();
  });

  it('keeps a line at nine players to the same card shapes', () => {
    const items = libraryStrip(src9, playHand(src9, [F, F, F]));
    expect(items[0]).toMatchObject({ text: 'UTG, UTG+1, UTG+2 fold' });
    expect(items.at(-1)).toMatchObject({ kind: 'slim' });
  });
});

describe('lines a tab starts on', () => {
  it('first to act folds everything before the seat', () => {
    expect(firstToActLine('6max', 'BTN')).toEqual([F, F, F]);
    expect(playHand(src, firstToActLine('6max', 'BTN')).node?.seat).toBe('BTN');
  });

  it('facing a raise folds the seats before the raiser and the ones between', () => {
    const line = facingOpenLine('6max', 'BB', 'CO');
    expect(line).toEqual([F, F, R, F, F]);
    const state = playHand(src, line);
    expect(state.node).toMatchObject({ kind: 'facing-open', seat: 'BB' });
  });

  it('facing a three-bet ends on the opener', () => {
    const state = playHand(fullSource(), facingThreeBetLine('6max', 'CO', 'BB'));
    expect(state.node).toMatchObject({ kind: 'facing-3bet', seat: 'CO' });
  });

  it('every facing-a-raise chart has a line that ends on its own decision, of any kind', () => {
    const full = fullSource();
    for (const chart of rawDataset.charts) {
      const state = playHand(full, lineForChart(chart));
      expect(state.node?.ref.kind, chart.id).toBe('vs-raise');
      expect(state.node?.ref.kind === 'vs-raise' && state.node.ref.chart.id, chart.id).toBe(chart.id);
    }
  });

  it('ends the line of a facing-4bet chart on the three-bettor and of a facing-5bet-allin chart on the opener', () => {
    const four = rawDataset.charts.find((c) => c.situation === 'facing-4bet')!;
    expect(lineForChart(four).slice(-1)).toEqual([R]);
    const five = rawDataset.charts.find((c) => c.situation === 'facing-5bet-allin')!;
    expect(lineForChart(five).slice(-2)).toEqual([R, 'allin']);
  });

  it('reads the line of a held chart of every kind from its id', () => {
    for (const chart of rawDataset.charts) {
      expect(lineForHeldChartId('6max', chart.id), chart.id).toEqual(lineForChart(chart));
    }
    expect(lineForHeldChartId('6max', 'not-a-chart')).toBeNull();
  });
});

describe('the Spots menu', () => {
  it('lists first-to-act spots for every seat that opens and keeps only spots with a chart', () => {
    const list = spotShortcuts(src);
    expect(list.filter((s) => s.id.startsWith('open-')).map((s) => s.label)).toEqual([
      'UTG first to act',
      'HJ first to act',
      'CO first to act',
      'BTN first to act',
      'SB first to act',
    ]);
    for (const item of list) expect(playHand(src, item.actions).node, item.id).not.toBeNull();
  });

  it('adds the four-bet and the five-bet all-in spots only when the data reaches them, each on its own chart', () => {
    const full = spotShortcuts(fullSource());
    const four = full.filter((s) => s.id.startsWith('4bet-'));
    const five = full.filter((s) => s.id.startsWith('5bet-'));
    expect(four.length).toBeGreaterThan(0);
    expect(five.length).toBeGreaterThan(0);
    for (const item of four) {
      const node = playHand(fullSource(), item.actions).node;
      expect(node?.kind, item.id).toBe('facing-4bet');
      expect(item.label, item.id).toMatch(/^[A-Z]+ facing a [A-Z]+ four-bet$/);
    }
    for (const item of five) {
      expect(playHand(fullSource(), item.actions).node?.kind, item.id).toBe('facing-5bet-allin');
      expect(item.label, item.id).toMatch(/^[A-Z]+ facing a [A-Z]+ all-in$/);
    }
    const heldOne = fullSourceHolding(rawDataset.charts.filter((c) => c.situation === 'facing-4bet').map((c) => c.id));
    expect(spotShortcuts(heldOne).some((s) => s.id.startsWith('4bet-'))).toBe(false);
  });

  it('keeps every spot unique', () => {
    const ids = spotShortcuts(fullSource()).map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has only opening spots at nine players', () => {
    const list = spotShortcuts(src9);
    expect(list).toHaveLength(8);
    expect(list.every((s) => s.id.startsWith('open-'))).toBe(true);
  });
});

describe('the action tiles', () => {
  it('give each action its share, its combos and an average EV when the chart has one', () => {
    const chart = listVsRaiseCharts(library, { situation: 'facing-3bet' })[0];
    const node = playHand(src, lineForChart(chart)).node!;
    const stats = actionStats(node);
    expect(stats.map((s) => s.action)).toEqual(node.options.map((o) => o.action));
    const total = stats.reduce((n, s) => n + s.pct, 0);
    expect(total).toBeCloseTo(100, 1);
    expect(stats[0].evBb).toBeNull();
    for (const s of stats.slice(1)) expect(s.combos).toBeGreaterThan(0);
    expect(stats.slice(1).some((s) => s.evBb !== null)).toBe(true);
  });

  it('do the same on the four-bet and five-bet all-in charts', () => {
    const four = playHand(fullSource(), [F, F, R, R, R]).node!;
    const stats = actionStats(four);
    expect(stats.map((s) => s.action)).toEqual(four.options.map((o) => o.action));
    expect(stats[0].evBb).toBeNull();
    expect(stats.slice(1).some((s) => s.evBb !== null)).toBe(true);
    const five = playHand(fullSource(), [F, F, R, R, R, 'allin']).node!;
    expect(actionStats(five).map((s) => s.action)).toEqual(['fold', 'call']);
  });

  it('sum their combos to the combos of the range', () => {
    const node = playHand(src, []).node!;
    const stats = actionStats(node);
    expect(stats.reduce((n, s) => n + s.combos, 0)).toBeCloseTo(1326, 0);
  });

  it('say a small share as under one percent', () => {
    expect(tilePercent(0.4)).toBe('<1%');
    expect(tilePercent(26.64)).toBe('26.6%');
    expect(signedBb(0.5612)).toBe('+0.56bb');
    expect(signedBb(-0.5)).toBe('-0.5bb');
  });
});

describe('the way on from the flop', () => {
  it('names the single-raised match-up with the big blind that Explore has', () => {
    expect(exploreMatchup(playHand(src, [F, F, F, R, F, C]))).toBe('btn-vs-bb');
  });

  it('gives no match-up for a three-bet pot or a hand that has not reached the flop', () => {
    expect(exploreMatchup(playHand(src, [F, F, R, F, F, R, C]))).toBeNull();
    expect(exploreMatchup(playHand(src, [F, F]))).toBeNull();
  });
});
