import type { PreflopDataset, Seat } from '@schema/preflop.types';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import open6 from '../src/data/preflop/cash-6max-100bb.json';
import open9 from '../src/data/preflop/cash-9max-100bb.json';
import raiseData from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import raiseStatus from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import {
  actionsFromCodes,
  buildWalkQuery,
  hasRaiseCharts,
  HELD_MESSAGE,
  parseWalkQuery,
  vsRaiseChartId,
  walkLine,
  walkSizes,
  type WalkAction,
  type WalkSource,
} from '../src/lib/preflop-walk';
import { createVsRaiseLibrary, heldVsRaiseChartIds } from '../src/lib/vs-raise';

const dataset = raiseData as unknown as VsRaiseDataset;
const status = raiseStatus as unknown as VsRaiseStatusFile;
const library = createVsRaiseLibrary(dataset, status);
const heldIds = heldVsRaiseChartIds(dataset, status);

function source6(openSizeBb = 2.5): WalkSource {
  return { format: '6max', openSizeBb, opening: open6 as unknown as PreflopDataset, vsRaise: library, heldIds };
}
const source9: WalkSource = { format: '9max', openSizeBb: 2.5, opening: open9 as unknown as PreflopDataset, vsRaise: null, heldIds: new Set() };

const SEATS: Seat[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];
const folds = (n: number): WalkAction[] => Array<WalkAction>(n).fill('fold');

/** The line where `opener` raises after everyone before folded, then the seats up to `hero` fold. */
function lineToFacingOpen(opener: Seat, hero: Seat): WalkAction[] {
  const o = SEATS.indexOf(opener);
  return [...folds(o), 'raise', ...folds(SEATS.indexOf(hero) - o - 1)];
}

const chartOf = (state: ReturnType<typeof walkLine>) => state.chart?.chart;

describe('the start of the line', () => {
  it('has under the gun to act with the opening chart', () => {
    const state = walkLine(source6(), []);
    expect(state.status).toBe('chart');
    expect(state.seat).toBe('UTG');
    expect(state.chart?.kind).toBe('open');
    expect(state.heading).toBe('Under the gun to act.');
    expect(state.chips).toEqual([]);
  });

  it('offers fold and raise whose shares add up to 100', () => {
    const { options } = walkLine(source6(), []);
    expect(options.map((o) => o.action)).toEqual(['fold', 'raise']);
    expect(options[0].pct + options[1].pct).toBeCloseTo(100, 6);
    expect(options[1].label).toBe('Raise 2.5bb');
    expect(options[0].pctText).toMatch(/^\d+\.\d%$/);
    expect(options.every((o) => o.enabled)).toBe(true);
  });

  it('names the later seats after folds', () => {
    const state = walkLine(source6(), folds(2));
    expect(state.seat).toBe('CO');
    expect(state.heading).toBe('Folded to the cutoff. Cutoff to act.');
    expect(state.chips.map((c) => [c.seat, c.text, c.actionIndex])).toEqual([
      ['UTG', 'folded', 0],
      ['HJ', 'folded', 1],
    ]);
  });
});

describe('an open and the seats after it', () => {
  it('reads "Cutoff raised to 2.5bb. Button to act."', () => {
    const state = walkLine(source6(), lineToFacingOpen('CO', 'BTN'));
    expect(state.heading).toBe('Cutoff raised to 2.5bb. Button to act.');
    expect(state.chips.at(-1)).toMatchObject({ seat: 'CO', text: 'raised to 2.5bb' });
  });

  it('shows the small blind raise as 3bb', () => {
    const state = walkLine(source6(), folds(4));
    expect(state.options.find((o) => o.action === 'raise')?.label).toBe('Raise 3bb');
  });

  const readyOpenPairs = library.charts.filter((c) => c.situation === 'facing-open');

  it('has a facing-an-open chart for 14 seat pairs', () => {
    expect(readyOpenPairs).toHaveLength(14);
  });

  it.each(readyOpenPairs.map((c) => [c.villainSeat, c.heroSeat] as const))('reaches %s opening, %s to act', (opener, hero) => {
    const state = walkLine(source6(), lineToFacingOpen(opener, hero));
    expect(state.status).toBe('chart');
    expect(state.seat).toBe(hero);
    expect(state.chart?.kind).toBe('vs-raise');
    const chart = chartOf(state);
    expect(chart).toMatchObject({ situation: 'facing-open', heroSeat: hero, villainSeat: opener });
    expect(state.actions).toHaveLength(lineToFacingOpen(opener, hero).length);
  });

  it('gives each facing-open option the chart total, and leaves out actions the solve never takes', () => {
    const state = walkLine(source6(), lineToFacingOpen('CO', 'BTN'));
    const chart = chartOf(state) as { totals: Record<string, number> };
    expect(state.options.map((o) => o.action)).toEqual(['fold', 'call', 'raise']);
    for (const option of state.options) expect(option.pct).toBe(chart.totals[option.action]);
    expect(state.options.find((o) => o.action === 'raise')?.label).toBe('Three-bet to 7.5bb');
  });

  it('has no chart for the big blind facing the small blind, so the small blind cannot raise', () => {
    const state = walkLine(source6(), folds(4));
    const raise = state.options.find((o) => o.action === 'raise');
    expect(raise?.enabled).toBe(false);
    expect(raise?.reason).toMatch(/^Not solved yet/);
    const tried = walkLine(source6(), [...folds(4), 'raise']);
    expect(tried.actions).toEqual(folds(4));
  });

  it('ends when everyone folds to the big blind', () => {
    const state = walkLine(source6(), folds(5));
    expect(state.status).toBe('ended');
    expect(state.seat).toBeNull();
    expect(state.message).toBe('Everyone folded to the big blind, who wins the pot.');
    expect(state.options).toEqual([]);
  });

  it('ends when the big blind folds to an open', () => {
    const state = walkLine(source6(), [...lineToFacingOpen('BTN', 'BB'), 'fold']);
    expect(state.status).toBe('ended');
    expect(state.message).toBe('Everyone folded. Button wins the pot.');
  });

  it('lets only the big blind call, since a call with seats behind is not solved', () => {
    const early = walkLine(source6(), lineToFacingOpen('UTG', 'HJ'));
    const call = early.options.find((o) => o.action === 'call');
    expect(call?.enabled).toBe(false);
    expect(call?.reason).toContain('Not solved yet');
    expect(walkLine(source6(), [...lineToFacingOpen('UTG', 'HJ'), 'call']).actions).toHaveLength(1);

    const bigBlind = walkLine(source6(), lineToFacingOpen('BTN', 'BB'));
    expect(bigBlind.options.find((o) => o.action === 'call')?.enabled).toBe(true);
    const called = walkLine(source6(), [...lineToFacingOpen('BTN', 'BB'), 'call']);
    expect(called.status).toBe('ended');
    expect(called.message).toContain('flop');
  });
});

describe('facing a three-bet', () => {
  const threeBetCharts = library.charts.filter((c) => c.situation === 'facing-3bet');
  const heldThreeBet = dataset.charts.filter((c) => c.situation === 'facing-3bet' && heldIds.has(c.id));
  const allThreeBet = dataset.charts.filter((c) => c.situation === 'facing-3bet');

  it('covers fifteen pairs, nine ready and six held', () => {
    expect(allThreeBet).toHaveLength(15);
    expect(threeBetCharts).toHaveLength(9);
    expect(heldThreeBet).toHaveLength(6);
  });

  /** Every pair the walk can reach: the opener is not the small blind, whose raise has no answer chart. */
  const reachable = allThreeBet.filter((c) => c.heroSeat !== 'SB');

  it.each(reachable.map((c) => [c.heroSeat, c.villainSeat, c.id] as const))('%s opens and %s re-raises', (opener, bettor, id) => {
    const line: WalkAction[] = [...lineToFacingOpen(opener, bettor), 'raise'];
    const state = walkLine(source6(), line);
    expect(state.actions).toEqual(line);
    expect(state.seat).toBe(opener);
    if (heldIds.has(id)) {
      expect(state.status).toBe('held');
      expect(state.chart).toBeNull();
      expect(state.message).toBe(HELD_MESSAGE);
      expect(state.options).toEqual([]);
    } else {
      expect(state.status).toBe('chart');
      expect(chartOf(state)).toMatchObject({ id, situation: 'facing-3bet' });
      expect(state.options.map((o) => o.action)).toEqual(['fold', 'call', 'allin']);
      expect(state.options.every((o) => o.enabled)).toBe(true);
    }
    const seatsAfter = SEATS.length - 1 - SEATS.indexOf(bettor);
    expect(state.chips.filter((c) => c.actionIndex === null)).toHaveLength(seatsAfter);
    expect(state.heading).toContain(heldIds.has(id) ? 're-raised.' : 're-raised to');
  });

  it('matches the ready flag of every chart in the status file', () => {
    for (const chart of allThreeBet.filter((c) => c.heroSeat !== 'SB')) {
      const line: WalkAction[] = [...lineToFacingOpen(chart.heroSeat, chart.villainSeat), 'raise'];
      const state = walkLine(source6(), line);
      expect(state.status === 'chart').toBe(status.charts[chart.id].ready);
    }
  });

  it('shows the cutoff opening and the button re-raising', () => {
    const state = walkLine(source6(), [...lineToFacingOpen('CO', 'BTN'), 'raise']);
    expect(state.heading).toBe('Cutoff raised to 2.5bb and the button re-raised to 7.5bb. Cutoff to act.');
    expect(state.chips.map((c) => c.text)).toEqual(['folded', 'folded', 'raised to 2.5bb', 're-raised to 7.5bb', 'folds, as the chart assumes', 'folds, as the chart assumes']);
  });

  it('words a held line without a size it does not have', () => {
    const state = walkLine(source6(), ['raise', 'raise']);
    expect(state.heading).toBe('Under the gun raised to 2.5bb and the hijack re-raised. Under the gun to act.');
  });

  it('ends on fold and call', () => {
    const base = [...lineToFacingOpen('CO', 'BTN'), 'raise'] as WalkAction[];
    expect(walkLine(source6(), [...base, 'fold']).message).toBe('Cutoff folds and the button wins the pot.');
    expect(walkLine(source6(), [...base, 'call']).status).toBe('ended');
  });

  it('goes to a held chart on the all-in, and every facing-an-all-in chart is held', () => {
    const base = [...lineToFacingOpen('CO', 'BTN'), 'raise'] as WalkAction[];
    const state = walkLine(source6(), [...base, 'allin']);
    expect(state.status).toBe('held');
    expect(state.seat).toBe('BTN');
    const allin = dataset.charts.filter((c) => c.situation === 'facing-4bet-allin');
    expect(allin).toHaveLength(15);
    expect(allin.every((c) => heldIds.has(c.id))).toBe(true);
  });

  it('reaches a held all-in chart for every ready three-bet chart', () => {
    for (const chart of reachable.filter((c) => !heldIds.has(c.id))) {
      const line: WalkAction[] = [...lineToFacingOpen(chart.heroSeat, chart.villainSeat), 'raise', 'allin'];
      const state = walkLine(source6(), line);
      expect(state.actions).toEqual(line);
      expect(state.status).toBe('held');
    }
  });

  it('builds ids the data uses', () => {
    for (const chart of dataset.charts) {
      expect(vsRaiseChartId('6max', chart.heroSeat, chart.villainSeat, chart.situation, 2.5)).toBe(chart.id);
    }
  });
});

describe('tables with opening charts only', () => {
  it.each([2, 3])('stops a raise at %sbb', (size) => {
    const state = walkLine(source6(size), []);
    expect(state.chart?.kind).toBe('open');
    const raise = state.options.find((o) => o.action === 'raise');
    expect(raise?.enabled).toBe(false);
    expect(raise?.reason).toContain('only the opening charts');
    expect(walkLine({ ...source6(size), vsRaise: null }, ['raise']).actions).toEqual([]);
  });

  it('walks nine players seat by seat to the big blind', () => {
    const state = walkLine(source9, folds(3));
    expect(state.seat).toBe('LJ');
    expect(state.heading).toBe('Folded to the lojack. Lojack to act.');
    const done = walkLine(source9, folds(8));
    expect(done.status).toBe('ended');
    expect(walkLine(source9, [...folds(7), 'raise']).actions).toEqual(folds(7));
  });

  it('shows the small blind raise at nine players as the chart says', () => {
    const sb = walkLine(source9, folds(7));
    expect(sb.seat).toBe('SB');
    expect(sb.options.find((o) => o.action === 'raise')?.label).toBe('Raise 3bb');
  });
});

describe('a line that is not valid', () => {
  it('falls back to the longest valid prefix', () => {
    const state = walkLine(source6(), ['fold', 'fold', 'allin', 'fold']);
    expect(state.actions).toEqual(['fold', 'fold']);
    expect(state.seat).toBe('CO');
  });

  it('stops at a call that cannot be followed', () => {
    expect(walkLine(source6(), ['fold', 'call']).actions).toEqual(['fold']);
  });

  it('stops when the hand has ended', () => {
    expect(walkLine(source6(), [...folds(5), 'fold']).actions).toEqual(folds(5));
  });
});

describe('the address', () => {
  it('reads a line', () => {
    expect(parseWalkQuery('?t=6&s=2.5&a=f,f,r')).toEqual({ format: '6max', openSizeBb: 2.5, codes: ['f', 'f', 'r'] });
  });

  it('falls back for odd values', () => {
    expect(parseWalkQuery('')).toEqual({ format: '6max', openSizeBb: 2.5, codes: [] });
    expect(parseWalkQuery('?t=7&s=9')).toMatchObject({ format: '6max', openSizeBb: 2.5 });
    expect(parseWalkQuery('?t=9&s=3')).toMatchObject({ format: '9max', openSizeBb: 2.5 });
    expect(parseWalkQuery('?t=6&s=3')).toMatchObject({ openSizeBb: 3 });
  });

  it('keeps only the codes before the first unknown one', () => {
    expect(actionsFromCodes(['f', 'x', 'r'])).toEqual(['fold']);
    expect(actionsFromCodes(['f', 'c', 'r', 'a'])).toEqual(['fold', 'call', 'raise', 'allin']);
  });

  it('writes a line that reads back the same', () => {
    const actions: WalkAction[] = ['fold', 'fold', 'raise'];
    const query = buildWalkQuery('6max', 2.5, actions);
    expect(query).toBe('t=6&s=2.5&a=f,f,r');
    const read = parseWalkQuery(query);
    expect(actionsFromCodes(read.codes)).toEqual(actions);
    expect(buildWalkQuery('9max', 2.5, [])).toBe('t=9&s=2.5');
  });

  it('knows which tables have raise charts', () => {
    expect(hasRaiseCharts('6max', 2.5)).toBe(true);
    expect(hasRaiseCharts('6max', 3)).toBe(false);
    expect(hasRaiseCharts('9max', 2.5)).toBe(false);
    expect(walkSizes('9max')).toEqual([2.5]);
  });
});
