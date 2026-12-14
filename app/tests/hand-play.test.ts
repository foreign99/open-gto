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
  onlyOpeningText,
  parseWalkQuery,
  playCell,
  playHand,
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
    expect(s.node?.options.map((x) => x.action)).toEqual(['fold', 'call', 'raise', 'allin']);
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
    const s = play(F, F, R, R, R);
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
      if (openSizeBb === 2.5) {
        expect(raised.node?.seat).toBe('BTN');
      } else {
        expect(raised.node).toBeNull();
        expect(raised.end).toEqual({
          kind: 'no-chart',
          title: NO_CHART_TITLE,
          detail: onlyOpeningText('6max', openSizeBb),
        });
      }
    }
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
