/**
 * The line logic of "Play a hand": every node kind, the pot and stack maths, a held chart, and
 * rewinding or branching a line. The walk visits every line the charts can follow.
 */
import type { PreflopDataset } from '@schema/preflop.types';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import open6 from '../src/data/preflop/cash-6max-100bb.json';
import open9 from '../src/data/preflop/cash-9max-100bb.json';
import raiseData from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import raiseStatus from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import {
  DEFAULT_PLAY_LINE,
  NO_CHART_TITLE,
  PLAY_SEATS,
  actionsFromCodes,
  buildWalkQuery,
  chartTotals,
  leadsToNoChart,
  onlyOpeningText,
  parseWalkQuery,
  playCell,
  playHand,
  sizesWithoutChart,
  walkSizes,
  type PlayAction,
  type PlaySource,
  type PlayState,
} from '../src/lib/hand-play';
import { playTableView } from '../src/lib/hand-play-view';
import { createVsRaiseLibrary, heldVsRaiseReasons } from '../src/lib/vs-raise';

const dataset = raiseData as unknown as VsRaiseDataset;
const status = raiseStatus as unknown as VsRaiseStatusFile;
const src: PlaySource = {
  format: '6max',
  openSizeBb: 2.5,
  opening: open6 as unknown as PreflopDataset,
  vsRaise: createVsRaiseLibrary(dataset, status),
  held: heldVsRaiseReasons(dataset, status),
};
const src9: PlaySource = {
  format: '9max',
  openSizeBb: 2.5,
  opening: open9 as unknown as PreflopDataset,
  vsRaise: null,
  held: new Map(),
};

const play = (...actions: PlayAction[]): PlayState => playHand(src, actions);
const F: PlayAction = 'fold';
const R: PlayAction = 'raise';
const C: PlayAction = 'call';
const A: PlayAction = 'allin';

describe('opening', () => {
  it('starts with the under the gun seat and the blinds posted', () => {
    const s = play();
    expect(s.node?.kind).toBe('open');
    expect(s.node?.seat).toBe('UTG');
    expect(s.pot).toBe(1.5);
    expect(s.seats.map((x) => [x.seat, x.put, x.stack])).toEqual([
      ['UTG', 0, 100],
      ['HJ', 0, 100],
      ['CO', 0, 100],
      ['BTN', 0, 100],
      ['SB', 0.5, 99.5],
      ['BB', 1, 99],
    ]);
    expect(s.seats.filter((x) => x.isToAct).map((x) => x.seat)).toEqual(['UTG']);
  });

  it('offers fold and raise with the chart share, and the shares add up to 100', () => {
    const o = play().node!.options;
    expect(o.map((x) => x.action)).toEqual(['fold', 'raise']);
    expect(o[1].label).toBe('Raise to 2.5bb');
    expect(o[1].size).toBe('2.5bb');
    expect(o[0].pct + o[1].pct).toBeCloseTo(100, 5);
  });

  it('moves to the next seat on a fold', () => {
    const s = play(F, F);
    expect(s.node?.seat).toBe('CO');
    expect(s.seats[0].folded).toBe(true);
    expect(s.seats[0].steps.map((x) => x.action)).toEqual([F]);
    expect(s.pot).toBe(1.5);
  });

  it('ends with the big blind winning when everyone folds', () => {
    const s = play(F, F, F, F, F);
    expect(s.node).toBeNull();
    expect(s.end?.kind).toBe('win');
    expect(s.pot).toBe(1.5);
    expect(s.toCall).toBeNull();
  });

  it('puts 2.5bb in for a raise and 3bb from the small blind', () => {
    expect(play(R).seats[0].put).toBe(2.5);
    const sb = play(F, F, F, F, R);
    expect(sb.seats[4].put).toBe(3);
    expect(sb.seats[4].stack).toBe(97);
    expect(sb.node?.seat).toBe('BB');
    expect(sb.pot).toBe(4);
  });
});

describe('facing an open', () => {
  it('the big blind faces the cutoff raise with the pot odds of a call', () => {
    const s = playHand(src, DEFAULT_PLAY_LINE);
    expect(s.node?.kind).toBe('facing-open');
    expect(s.node?.seat).toBe('BB');
    expect(s.node?.opener).toBe('CO');
    expect(s.node?.options.map((x) => x.action)).toEqual(['fold', 'call', 'raise']);
    expect(s.pot).toBe(4);
    expect(s.toCall).toBe(1.5);
    expect(s.potOddsPct).toBeCloseTo((1.5 / 5.5) * 100, 5);
    expect(s.seats[3].folded).toBe(true);
  });

  it('keeps the next seat facing the open after a fold', () => {
    const s = play(R, F);
    expect(s.node?.kind).toBe('facing-open');
    expect(s.node?.seat).toBe('CO');
    expect(s.node?.opener).toBe('UTG');
  });

  it('hands the pot to the opener when everyone behind folds', () => {
    const s = play(R, F, F, F, F, F);
    expect(s.end?.kind).toBe('win');
    expect(s.end?.title).toContain('wins the pot');
  });

  it('goes to the flop when the big blind calls', () => {
    const s = playHand(src, [...DEFAULT_PLAY_LINE, C]);
    expect(s.end?.kind).toBe('flop');
    expect(s.pot).toBe(5.5);
    expect(s.seats[5].put).toBe(2.5);
  });

  it('shows a call with players behind as planned and ends the line', () => {
    const s = play(R, C);
    expect(s.end?.kind).toBe('planned');
    expect(s.node).toBeNull();
    expect(s.seats[2].note).toContain('Planned');
    expect(s.pot).toBe(2.5 + 2.5 + 1.5);
  });
});

describe('facing a three-bet', () => {
  const threeBet = play(F, F, R, R);

  it('puts the three-bet in and gives the opener the decision', () => {
    expect(threeBet.node?.kind).toBe('facing-3bet');
    expect(threeBet.node?.seat).toBe('CO');
    expect(threeBet.node?.bettor).toBe('BTN');
    expect(threeBet.seats[3].put).toBe(7.5);
    expect(threeBet.pot).toBe(2.5 + 7.5 + 1.5);
    expect(threeBet.toCall).toBe(5);
    expect(threeBet.potOddsPct).toBeCloseTo((5 / (11.5 + 5)) * 100, 5);
  });

  it('takes the seats behind the three-bettor as folded and says so', () => {
    expect(threeBet.seats[4].folded).toBe(true);
    expect(threeBet.seats[4].assumedFold).toBe(true);
    expect(threeBet.seats[5].note).toContain('Planned');
  });

  it('ends on a fold, a call and the flop', () => {
    expect(play(F, F, R, R, F).end?.kind).toBe('win');
    const call = play(F, F, R, R, C);
    expect(call.end?.kind).toBe('flop');
    expect(call.pot).toBe(7.5 + 7.5 + 1.5);
  });

  it('shows a cold four-bet as planned: the seats behind fold for now', () => {
    expect(threeBet.seats[4].note).toContain('Cold four-bet');
    expect(threeBet.seats[5].note).toContain('Cold four-bet');
  });

  it('ends on no chart when the opener four-bets and that chart is not ready', () => {
    const coVsBtn = dataset.charts.find((c) => c.id === 'cash-100bb-6max-CO-vs-BTN-facing-3bet-2.5')!;
    const withFourBet = { ...coVsBtn, actions: ['fold', 'call', 'raise', 'allin'] as PlayAction[], totals: { ...coVsBtn.totals, raise: 5 } };
    const customData: VsRaiseDataset = {
      ...dataset,
      charts: dataset.charts.map((c) => (c.id === coVsBtn.id ? withFourBet : c)),
    };
    const customSrc: PlaySource = {
      ...src,
      vsRaise: createVsRaiseLibrary(customData, status),
      held: heldVsRaiseReasons(customData, status),
    };
    const s = playHand(customSrc, [F, F, R, R, R]);
    expect(s.node).toBeNull();
    expect(s.end?.kind).toBe('no-chart');
    expect(s.end?.title).toBe(NO_CHART_TITLE);
  });
});

describe('facing an all-in and held charts', () => {
  it('never shows a chart that is held, and says so plainly', () => {
    const s = play(F, F, R, R, A);
    expect(s.node).toBeNull();
    expect(s.end?.kind).toBe('no-chart');
    expect(s.end?.title).toBe(NO_CHART_TITLE);
    expect(s.pot).toBe(100 + 7.5 + 1.5);
    expect(s.seats[2].put).toBe(100);
  });

  it('every held chart id is missing from the ready library', () => {
    for (const id of src.held.keys()) expect(src.vsRaise!.charts.some((c) => c.id === id)).toBe(false);
  });
});

describe('rewind and branch', () => {
  it('replaying a shorter line is the same as stopping there', () => {
    const long = playHand(src, DEFAULT_PLAY_LINE);
    const short = playHand(src, DEFAULT_PLAY_LINE.slice(0, 3));
    expect(short.node?.seat).toBe('BTN');
    expect(long.steps.slice(0, 3).map((x) => x.action)).toEqual(short.steps.map((x) => x.action));
  });

  it('branching from an earlier seat drops the rest', () => {
    const branch = playHand(src, [R]);
    expect(branch.node?.seat).toBe('HJ');
    expect(branch.node?.kind).toBe('facing-open');
    expect(branch.steps).toHaveLength(1);
  });

  it('stops at an action the position does not offer', () => {
    const s = play(C, F);
    expect(s.actions).toEqual([]);
    expect(s.node?.seat).toBe('UTG');
  });

  it('ignores actions after the hand has ended', () => {
    const s = play(F, F, F, F, F, F, F);
    expect(s.actions).toHaveLength(5);
  });

  it('does not offer a trace all-in facing an open, so a=f,f,r,f,f,a does not reach a facing-3bet chart', () => {
    const s = playHand(src, actionsFromCodes(['f', 'f', 'r', 'f', 'f', 'a']));
    expect(s.node?.kind).toBe('facing-open');
    expect(s.node?.seat).toBe('BB');
    expect(s.actions).toEqual([F, F, R, F, F]);
  });

  it('ends with EARLY_ALLIN and the all-in amount if a facing-open chart ever offers all-in', () => {
    const bbVsCo = dataset.charts.find((c) => c.id === 'cash-100bb-6max-BB-vs-CO-facing-open-2.5')!;
    const boosted = {
      ...bbVsCo,
      totals: { ...bbVsCo.totals, allin: 5 },
      hands: {
        ...bbVsCo.hands,
        AA: { ...bbVsCo.hands.AA, inRange: true, heroWeight: 1, fold: 0, call: 0, raise: 0, allin: 100 },
      },
    };
    const customData: VsRaiseDataset = {
      ...dataset,
      charts: dataset.charts.map((c) => (c.id === bbVsCo.id ? boosted : c)),
    };
    const customSrc: PlaySource = {
      ...src,
      vsRaise: createVsRaiseLibrary(customData, status),
      held: heldVsRaiseReasons(customData, status),
    };
    const s = playHand(customSrc, [F, F, R, F, F, A]);
    expect(s.node).toBeNull();
    expect(s.end).toEqual({
      kind: 'no-chart',
      title: NO_CHART_TITLE,
      detail: 'Not solved yet. The data has no chart after an all-in at this point.',
    });
    expect(s.seats.find((x) => x.seat === 'BB')!.put).toBe(100);
  });
});

describe('every line the charts follow', () => {
  const visits: { line: PlayAction[]; state: PlayState }[] = [];
  const walk = (line: PlayAction[]) => {
    const state = playHand(src, line);
    visits.push({ line, state });
    for (const o of state.node?.options ?? []) walk([...line, o.action]);
  };
  walk([]);

  it('visits many lines', () => {
    expect(visits.length).toBeGreaterThan(100);
  });

  it('has options that add up to 100 and a pot that matches what is in front of the seats', () => {
    for (const { state } of visits) {
      const total = state.seats.reduce((sum, x) => sum + x.put, 0);
      expect(state.pot).toBeCloseTo(total, 6);
      for (const x of state.seats) expect(x.stack).toBeCloseTo(100 - x.put, 6);
      if (state.node) {
        const sum = state.node.options.reduce((n, o) => n + o.pct, 0);
        expect(sum).toBeGreaterThan(99);
        expect(sum).toBeLessThan(101);
        expect(state.seats.filter((x) => x.isToAct)).toHaveLength(1);
      } else expect(state.end).not.toBeNull();
    }
  });

  it('has the pot the chart itself expects at every facing node', () => {
    for (const { state } of visits) {
      const ref = state.node?.ref;
      if (ref?.kind !== 'vs-raise') continue;
      expect(state.pot).toBeCloseTo(ref.chart.sizes.potBb, 6);
      expect(state.toCall).toBeCloseTo(ref.chart.sizes.toCallBb, 6);
    }
  });

  it('only ever ends on a chart when one is ready', () => {
    for (const { state } of visits) if (state.end?.kind === 'no-chart') expect(state.end.title).toBe(NO_CHART_TITLE);
  });

  it('keeps the seats in acting order', () => {
    expect(PLAY_SEATS).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
  });

  it('reaches every ready facing-a-raise chart and every held chart with its own reason', () => {
    const library = src.vsRaise!;
    const reachedCharts = new Set(visits.flatMap((v) => (v.state.node?.ref.kind === 'vs-raise' ? [v.state.node.ref.chart.id] : [])));
    expect([...reachedCharts].sort()).toEqual(library.charts.map((c) => c.id).sort());

    const readyThreeBet = new Set(
      library.charts.filter((c) => c.situation === 'facing-3bet' && (c.totals.allin ?? 0) >= 0.05).map((c) => `${c.heroSeat}-${c.villainSeat}`),
    );
    const expectedHeld = dataset.charts.filter((c) => {
      if (!src.held.has(c.id)) return false;
      return c.situation === 'facing-3bet' || readyThreeBet.has(`${c.villainSeat}-${c.heroSeat}`);
    });
    const reachedHeld = visits.filter((v) => v.state.end?.kind === 'no-chart' && v.state.end.detail.includes('still held for review'));
    expect(reachedHeld).toHaveLength(expectedHeld.length);
    for (const chart of expectedHeld) {
      expect(reachedHeld.some((v) => v.state.end!.detail.includes(src.held.get(chart.id)!))).toBe(true);
    }
  });

  it('matches ready flags to the status file and has a held all-in chart for every ready three-bet chart', () => {
    const library = src.vsRaise!;
    const readyIds = Object.entries(status.charts)
      .filter(([, entry]) => entry.ready)
      .map(([id]) => id)
      .sort();
    const heldIds = Object.entries(status.charts)
      .filter(([, entry]) => !entry.ready)
      .map(([id]) => id)
      .sort();
    expect(library.charts.map((c) => c.id).sort()).toEqual(readyIds);
    expect([...src.held.keys()].sort()).toEqual(heldIds);

    for (const chart of library.charts.filter((c) => c.situation === 'facing-3bet')) {
      const follow = dataset.charts.find(
        (c) => c.situation === 'facing-4bet-allin' && c.heroSeat === chart.villainSeat && c.villainSeat === chart.heroSeat,
      );
      expect(follow, `missing facing-4bet-allin after ${chart.id}`).toBeDefined();
      expect(src.held.has(follow!.id)).toBe(true);
    }
  });
});

describe('chart cells', () => {
  it('weights the totals of an opening chart by combinations', () => {
    const ref = play().node!.ref;
    const t = chartTotals(ref);
    expect(t.fold + t.raise).toBeCloseTo(100, 4);
    expect(t.raise).toBeGreaterThan(5);
    expect(t.raise).toBeLessThan(30);
  });

  it('reads a hand and takes the most played action', () => {
    const cell = playCell(play().node!.ref, 'AA')!;
    expect(cell.top).toBe('raise');
    expect(cell.combos).toBe(6);
    expect(playCell(play().node!.ref, '72o')!.top).toBe('fold');
  });
});

describe('nine players and open sizes', () => {
  it('walks nine-player opening seats and ends with the nine-player reason after a raise', () => {
    const mid = playHand(src9, [F, F, F]);
    expect(mid.seats).toHaveLength(9);
    expect(mid.seats.map((s) => s.seat)).toEqual(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(mid.node?.seat).toBe('LJ');
    expect(playTableView(mid).summary).toMatch(/^9 players/);

    const raised = playHand(src9, [F, F, R]);
    expect(raised.node).toBeNull();
    expect(raised.end).toEqual({
      kind: 'no-chart',
      title: NO_CHART_TITLE,
      detail: onlyOpeningText('9max', 2.5),
    });
  });

  it('walks every six-player open size and explains why 2bb and 3bb stop after a raise', () => {
    for (const openSizeBb of walkSizes('6max')) {
      const s: PlaySource = { ...src, openSizeBb, vsRaise: openSizeBb === 2.5 ? src.vsRaise : null };
      const open = playHand(s, [F, F]);
      expect(open.node?.seat).toBe('CO');
      expect(open.node?.options[1].size).toBe(`${openSizeBb}bb`);

      const raised = playHand(s, [F, F, R]);
      expect(raised.seats.find((x) => x.seat === 'CO')!.put).toBe(openSizeBb);
      expect(raised.seats.find((x) => x.seat === 'CO')!.stack).toBe(100 - openSizeBb);
      expect(raised.pot).toBeCloseTo(openSizeBb + 1.5, 6);
      if (openSizeBb === 2.5) {
        expect(raised.node?.seat).toBe('BTN');
        expect(raised.toCall).toBe(2.5);
      } else {
        expect(raised.node).toBeNull();
        expect(raised.toCall).toBeNull();
        expect(raised.end).toEqual({
          kind: 'no-chart',
          title: NO_CHART_TITLE,
          detail: onlyOpeningText('6max', openSizeBb),
        });
      }
      const sbOpen = playHand(s, [F, F, F, F]);
      expect(sbOpen.pot).toBe(1.5);
      expect(sbOpen.toCall).toBe(0.5);
      const sbRaised = playHand(s, [F, F, F, F, R]);
      expect(sbRaised.seats.find((x) => x.seat === 'SB')!.put).toBe(openSizeBb + 0.5);
      expect(sbRaised.pot).toBeCloseTo(openSizeBb + 1.5, 6);
    }
  });

  it('uses the nine-player small blind raise size of 3bb', () => {
    const sb = playHand(src9, [F, F, F, F, F, F, F]);
    expect(sb.node?.seat).toBe('SB');
    expect(sb.node?.options[1].size).toBe('3bb');
    expect(sb.pot).toBe(1.5);
    expect(sb.toCall).toBe(0.5);

    const raised = playHand(src9, [F, F, F, F, F, F, F, R]);
    expect(raised.seats.find((x) => x.seat === 'SB')!.put).toBe(3);
    expect(raised.seats.find((x) => x.seat === 'SB')!.stack).toBe(97);
    expect(raised.pot).toBe(4);
  });

  it('keeps pot equal to chips in front on every reachable line across 6-max (2, 2.5, 3bb) and 9-max', () => {
    const allSources: PlaySource[] = [
      ...[2, 2.5, 3].map((openSizeBb) => ({ ...src, openSizeBb, vsRaise: openSizeBb === 2.5 ? src.vsRaise : null })),
      src9,
    ];
    for (const s of allSources) {
      const visit = (line: PlayAction[]) => {
        const state = playHand(s, line);
        const view = playTableView(state);
        expect(state.pot).toBeCloseTo(
          state.seats.reduce((sum, seat) => sum + seat.put, 0),
          9,
        );
        expect(view.pot).toBeCloseTo(
          view.seats.reduce((sum, seat) => sum + seat.put, 0),
          9,
        );
        expect(view.seats.every((seat) => seat.stack >= 0 && seat.stack + seat.put === 100)).toBe(true);
        for (const o of state.node?.options ?? []) visit([...line, o.action]);
      };
      visit([]);
    }
  });
});

describe('table view', () => {
  const putOf = (view: ReturnType<typeof playTableView>, seat: string) => view.seats.find((s) => s.seat === seat)!.put;

  it('posts the blinds before anyone acts', () => {
    const view = playTableView(play());
    expect(putOf(view, 'SB')).toBe(0.5);
    expect(putOf(view, 'BB')).toBe(1);
    expect(view.pot).toBe(1.5);
    expect(view.seats.find((s) => s.seat === 'UTG')).toMatchObject({ acting: true, folded: false, stack: 100 });
    expect(view.seats.filter((s) => s.dealer).map((s) => s.seat)).toEqual(['BTN']);
  });

  it('adds up an open, a re-raise and the assumed folds', () => {
    const view = playTableView(play(F, F, R, R));
    expect(putOf(view, 'CO')).toBe(2.5);
    expect(putOf(view, 'BTN')).toBe(7.5);
    expect(view.seats.find((s) => s.seat === 'BTN')!.stack).toBe(92.5);
    expect(view.pot).toBe(2.5 + 7.5 + 0.5 + 1);
    expect(view.seats.filter((s) => s.folded).map((s) => s.seat)).toEqual(['UTG', 'HJ', 'SB', 'BB']);
    expect(view.seats.find((s) => s.acting)!.seat).toBe('CO');
  });

  it('matches a call to the highest bet and an all-in to the stack', () => {
    expect(putOf(playTableView(play(F, F, R, R, C)), 'CO')).toBe(7.5);
    const allin = playTableView(play(F, F, R, R, A));
    expect(putOf(allin, 'CO')).toBe(100);
    expect(allin.seats.find((s) => s.seat === 'BTN')!.acting).toBe(false);
  });

  it('raises the small blind from its posted half blind', () => {
    const view = playTableView(play(F, F, F, F, R));
    expect(putOf(view, 'SB')).toBe(3);
    expect(view.pot).toBe(4);
  });

  it('says who put in what, the pot and who acts', () => {
    const { summary } = playTableView(play(F, F, R));
    expect(summary).toContain('Cutoff: raised to 2.5 big blinds, 2.5 big blinds in front, 97.5 big blinds behind.');
    expect(summary).toContain('Button, has the dealer button: has not acted');
    expect(summary).toContain('Pot 4 big blinds. Button is to act.');
  });
});

describe('address query round trip', () => {
  it('parses and rebuilds six-player and nine-player addresses identically', () => {
    for (const query of ['t=6&s=2.5', 't=6&s=2.5&a=f,f,r,r', 't=6&s=3&a=f,f', 't=9&s=2.5&a=f,f,f']) {
      const parsed = parseWalkQuery(`?${query}`);
      const rebuilt = buildWalkQuery(parsed.format, parsed.openSizeBb, actionsFromCodes(parsed.codes));
      expect(rebuilt).toBe(query);
    }
  });

  it('falls back to valid defaults on missing or odd query parameters', () => {
    expect(parseWalkQuery('')).toEqual({ format: '6max', openSizeBb: 2.5, codes: [] });
    expect(parseWalkQuery('?t=9&s=3&a=f,r')).toEqual({ format: '9max', openSizeBb: 2.5, codes: ['f', 'r'] });
    expect(actionsFromCodes(['f', 'r', 'bogus', 'c'])).toEqual(['fold', 'raise']);
  });
});

describe('choices that lead to a spot with no chart', () => {
  it('flags an all-in facing an open, and nothing else on the default line', () => {
    const actions = [...DEFAULT_PLAY_LINE];
    expect(leadsToNoChart(src, actions, 3, 'allin')).toBe(playHand(src, [F, F, R, 'allin']).end?.kind === 'no-chart');
    expect(leadsToNoChart(src, actions, 2, R)).toBe(false);
    expect(leadsToNoChart(src, actions, 0, F)).toBe(false);
  });

  it('flags every raise at nine players, where only opening charts are solved', () => {
    const nine: PlaySource = { ...src, format: '9max', opening: open9 as unknown as PreflopDataset };
    expect(leadsToNoChart(nine, [], 0, R)).toBe(true);
    expect(leadsToNoChart(nine, [], 0, F)).toBe(false);
  });

  it('offers only 2.5bb once the line has a raise', () => {
    expect(sizesWithoutChart('6max', [])).toEqual([]);
    expect(sizesWithoutChart('6max', [F, F])).toEqual([]);
    expect(sizesWithoutChart('6max', [F, F, R])).toEqual([2, 3]);
    expect(sizesWithoutChart('9max', [F, R])).toEqual([]);
  });
});
