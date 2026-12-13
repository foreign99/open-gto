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
import { createVsRaiseLibrary, heldVsRaiseReasons } from '../src/lib/vs-raise';

const dataset = raiseData as unknown as VsRaiseDataset;
const status = raiseStatus as unknown as VsRaiseStatusFile;
const library = createVsRaiseLibrary(dataset, status);
const heldIds = heldVsRaiseReasons(dataset, status);

function source6(openSizeBb = 2.5): WalkSource {
  return { format: '6max', openSizeBb, opening: open6 as unknown as PreflopDataset, vsRaise: library, held: heldIds };
}
const source9: WalkSource = { format: '9max', openSizeBb: 2.5, opening: open9 as unknown as PreflopDataset, vsRaise: null, held: new Map() };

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
    expect((options[0].pct ?? 0) + (options[1].pct ?? 0)).toBeCloseTo(100, 6);
    expect(options[1].label).toBe('Raise to 2.5bb');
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
    expect(state.options.find((o) => o.action === 'raise')?.label).toBe('Raise to 3bb');
  });

  const readyOpenPairs = library.charts.filter((c) => c.situation === 'facing-open');

  it('has a facing-an-open chart for all 15 seat pairs', () => {
    expect(readyOpenPairs).toHaveLength(15);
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

  it('gives the big blind its own chart against a small blind raise', () => {
    const bigBlind = walkLine(source6(), [...folds(4), 'raise']);
    expect(bigBlind.status).toBe('chart');
    expect(chartOf(bigBlind)?.id).toBe('cash-100bb-6max-BB-vs-SB-facing-open-2.5');
    expect(bigBlind.heading).toBe('Small blind raised to 3bb. Big blind to act.');
    expect(bigBlind.options.map((o) => o.label)).toEqual(['Fold', 'Call 3bb', 'Three-bet to 9bb']);
  });

  it('lets the small blind raise into a big blind step that has no chart but leads on to a re-raise', () => {
    // A data set without the big blind's chart against the small blind, as before that chart was published.
    const without = (id: string) => ({
      data: { ...dataset, charts: dataset.charts.filter((c) => c.id !== id) },
      status: { ...status, charts: Object.fromEntries(Object.entries(status.charts).filter(([key]) => key !== id)) },
    });
    const { data, status: statusWithout } = without('cash-100bb-6max-BB-vs-SB-facing-open-2.5');
    const bridgeSource: WalkSource = { ...source6(), vsRaise: createVsRaiseLibrary(data, statusWithout), held: heldVsRaiseReasons(data, statusWithout) };
    const state = walkLine(bridgeSource, folds(4));
    expect(state.options.find((o) => o.action === 'raise')?.enabled).toBe(true);
    const bigBlind = walkLine(bridgeSource, [...folds(4), 'raise']);
    expect(bigBlind.status).toBe('no-chart');
    expect(bigBlind.seat).toBe('BB');
    expect(bigBlind.chart).toBeNull();
    expect(bigBlind.heading).toBe('Small blind raised to 3bb. Big blind to act.');
    expect(bigBlind.message).toMatch(/^Not solved yet\. There is no chart for the big blind facing a raise from the small blind/);
    expect(bigBlind.options).toEqual([{ action: 'raise', label: 'Re-raise to 9bb', pct: null, pctText: '', enabled: true }]);
    expect(walkLine(bridgeSource, [...folds(4), 'raise', 'fold']).actions).toEqual([...folds(4), 'raise']);
  });

  it('reaches the small blind facing the big blind re-raise, the size from that chart', () => {
    const line: WalkAction[] = [...folds(4), 'raise', 'raise'];
    const state = walkLine(source6(), line);
    expect(state.actions).toEqual(line);
    expect(state.status).toBe('chart');
    expect(chartOf(state)?.id).toBe('cash-100bb-6max-SB-vs-BB-facing-3bet-2.5');
    expect(state.heading).toBe('Small blind raised to 3bb and the big blind re-raised to 9bb. Small blind to act.');
    expect(state.chips.at(-1)).toMatchObject({ seat: 'BB', text: 're-raised to 9bb', actionIndex: 5 });
    const allin = walkLine(source6(), [...line, 'allin']);
    expect(allin.status).toBe('held');
    expect(allin.heading).toBe('Small blind raised to 3bb, the big blind re-raised to 9bb and the small blind went all-in for 100bb. Big blind to act.');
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

  it('covers fifteen pairs, all ready', () => {
    expect(allThreeBet).toHaveLength(15);
    expect(threeBetCharts).toHaveLength(15);
    expect(heldThreeBet).toHaveLength(0);
  });

  /** Ready three-bet charts whose four-bet raise takes at least 0.05% of the range, so the step offers it. */
  const OFFERS_FOUR_BET = new Set(['UTG-vs-BB', 'HJ-vs-BB', 'CO-vs-BB', 'BTN-vs-SB', 'BTN-vs-BB', 'SB-vs-BB'].map((pair) => `cash-100bb-6max-${pair}-facing-3bet-2.5`));
  /** Ready three-bet charts whose all-in takes under 0.05% of the range, so the step does not offer it. */
  const NO_ALLIN = new Set(['BTN-vs-BB'].map((pair) => `cash-100bb-6max-${pair}-facing-3bet-2.5`));
  const offered = (id: string) => ['fold', 'call', ...(OFFERS_FOUR_BET.has(id) ? ['raise'] : []), ...(NO_ALLIN.has(id) ? [] : ['allin'])];

  /** Pairs reached through a facing-an-open chart; the small blind's line goes through its open against the big blind. */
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
      expect(state.detail).toMatch(/^Held because the solve folds A\w+|^Held because the solve folds K6s/);
      expect(state.options).toEqual([]);
    } else {
      expect(state.status).toBe('chart');
      expect(chartOf(state)).toMatchObject({ id, situation: 'facing-3bet' });
      expect(state.options.map((o) => o.action)).toEqual(offered(id));
      expect(state.options.filter((o) => o.action !== 'raise').every((o) => o.enabled)).toBe(true);
      // The four-bet is greyed: only the all-in four-bet is solved.
      for (const option of state.options.filter((o) => o.action === 'raise')) {
        expect(option.enabled).toBe(false);
        expect(option.reason).toMatch(/^Not solved yet\. /);
      }
    }
    const seatsAfter = SEATS.length - 1 - SEATS.indexOf(bettor);
    expect(state.chips.filter((c) => c.actionIndex === null)).toHaveLength(seatsAfter);
    const threeBetTo = dataset.charts.find((c) => c.id === id)?.sizes.threeBetToBb;
    expect(state.heading).toContain(`re-raised to ${threeBetTo}bb. `);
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

  it('words a held line with the re-raise size from the chart before it', () => {
    const state = walkLine(source6(), [...lineToFacingOpen('UTG', 'BB'), 'raise', 'allin']);
    expect(state.status).toBe('held');
    expect(state.heading).toBe('Under the gun raised to 2.5bb, the big blind re-raised to 10bb and under the gun went all-in for 100bb. Big blind to act.');
    expect(state.detail).toMatch(/^Held because four-bet pots are simplified/);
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
    for (const chart of reachable.filter((c) => !heldIds.has(c.id) && !NO_ALLIN.has(c.id))) {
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
    expect(sb.options.find((o) => o.action === 'raise')?.label).toBe('Raise to 3bb');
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
