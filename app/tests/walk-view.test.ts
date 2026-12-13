import type { PreflopDataset, Seat } from '@schema/preflop.types';
import type { VsRaiseDataset, VsRaiseStatusFile } from '@schema/vs-raise.types';
import { describe, expect, it } from 'vitest';
import open6 from '../src/data/preflop/cash-6max-100bb.json';
import open9 from '../src/data/preflop/cash-9max-100bb.json';
import raiseData from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.json';
import raiseStatus from '../src/data/vs-raise/cash-6max-100bb-vs-raise-2.5.status.json';
import { walkLine, type WalkAction, type WalkSource, type WalkState } from '../src/lib/preflop-walk';
import { createVsRaiseLibrary, heldVsRaiseReasons } from '../src/lib/vs-raise';
import { seatBoxes, STACK_BB, tableView } from '../src/lib/walk-view';

const dataset = raiseData as unknown as VsRaiseDataset;
const status = raiseStatus as unknown as VsRaiseStatusFile;
const library = createVsRaiseLibrary(dataset, status);
const held = heldVsRaiseReasons(dataset, status);

const source6: WalkSource = { format: '6max', openSizeBb: 2.5, opening: open6 as unknown as PreflopDataset, vsRaise: library, held };
const source9: WalkSource = { format: '9max', openSizeBb: 2.5, opening: open9 as unknown as PreflopDataset, vsRaise: null, held: new Map() };

const codes = (text: string): WalkAction[] =>
  text.split('').map((c) => ({ f: 'fold', c: 'call', r: 'raise', a: 'allin' })[c] as WalkAction);
const boxesFor = (src: WalkSource, line: string) => seatBoxes(src, walkLine(src, codes(line)));
const tableFor = (src: WalkSource, line: string) => tableView(src, walkLine(src, codes(line)));
const putOf = (view: ReturnType<typeof tableView>, seat: Seat) => view.seats.find((s) => s.seat === seat)!.put;

describe('seat boxes', () => {
  it('start with the first seat to act and the rest waiting', () => {
    const boxes = boxesFor(source6, '');
    expect(boxes.map((b) => b.seat)).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(boxes.map((b) => b.status)).toEqual(['acting', 'waiting', 'waiting', 'waiting', 'waiting', 'waiting']);
    expect(boxes[0].steps[0].options.map((o) => o.action)).toEqual(['fold', 'raise']);
    expect(boxes[1].steps).toEqual([]);
  });

  it('keep every action of a seat that has acted, with its choice marked', () => {
    const boxes = boxesFor(source6, 'ffr');
    const utg = boxes[0].steps[0];
    expect(boxes[0].status).toBe('done');
    expect(utg.chosen).toBe('fold');
    expect(utg.options.map((o) => o.action)).toEqual(['fold', 'raise']);
    expect(boxes[2].steps[0]).toMatchObject({ chosen: 'raise', actionIndex: 2, acting: false });
    expect(boxes[3]).toMatchObject({ status: 'acting' });
    expect(boxes[3].steps[0].options.map((o) => o.action)).toEqual(['fold', 'call', 'raise']);
  });

  it('give the opener two steps after a re-raise, and fold the blinds', () => {
    const boxes = boxesFor(source6, 'ffrr');
    const co = boxes[2];
    expect(co.status).toBe('acting');
    expect(co.steps.map((s) => [s.label, s.chosen, s.acting])).toEqual([
      ['Opening', 'raise', false],
      ['Facing the re-raise', null, true],
    ]);
    expect(co.steps[0].summary).toBe('Raised to 2.5bb');
    expect(co.steps[1].options.map((o) => o.action)).toEqual(['fold', 'call', 'allin']);
    expect(boxes.slice(4).map((b) => b.status)).toEqual(['assumed', 'assumed']);
    expect(boxes[3].steps).toHaveLength(1);
  });

  it('mark seats not reached when the line ends', () => {
    const boxes = boxesFor(source6, 'ffrrf');
    expect(boxes.every((b) => b.status !== 'acting')).toBe(true);
    expect(boxes.map((b) => b.status).slice(-2)).toEqual(['assumed', 'assumed']);
    const early = boxesFor(source6, 'ffffff'.slice(0, 4) + 'f');
    expect(early.at(-1)!.status).toBe('not-reached');
  });

  it('change an earlier seat by walking the prefix', () => {
    const swapped = walkLine(source6, codes('ffrr').slice(0, 2).concat('fold'));
    expect(swapped.seat).toBe('BTN');
  });

  it('give the bridge step its single re-raise and the held chart no buttons', () => {
    // Without the big blind's chart against the small blind, its step becomes the bridge.
    const id = 'cash-100bb-6max-BB-vs-SB-facing-open-2.5';
    const data = { ...dataset, charts: dataset.charts.filter((c) => c.id !== id) };
    const statusWithout = { ...status, charts: Object.fromEntries(Object.entries(status.charts).filter(([key]) => key !== id)) };
    const bridgeSource: WalkSource = { ...source6, vsRaise: createVsRaiseLibrary(data, statusWithout), held: heldVsRaiseReasons(data, statusWithout) };
    const bridge = boxesFor(bridgeSource, 'ffffr');
    const bb = bridge[5];
    expect(bb.status).toBe('acting');
    expect(bb.steps[0].options.map((o) => o.label)).toEqual(['Re-raise to 9bb']);
    expect(boxesFor(source6, 'ffffr')[5].steps[0].options.map((o) => o.label)).toEqual(['Fold', 'Call 3bb', 'Three-bet to 9bb']);
    const heldBoxes = boxesFor(source6, 'rffffra');
    expect(heldBoxes[5].status).toBe('acting');
    expect(heldBoxes[5].steps.at(-1)!.options).toEqual([]);
  });

  it('cover nine seats', () => {
    const boxes = boxesFor(source9, 'fff');
    expect(boxes).toHaveLength(9);
    expect(boxes[3].status).toBe('acting');
  });
});

describe('the table view', () => {
  it('posts the blinds before anyone acts', () => {
    const view = tableFor(source6, '');
    expect(putOf(view, 'SB')).toBe(0.5);
    expect(putOf(view, 'BB')).toBe(1);
    expect(view.pot).toBe(1.5);
    expect(view.seats.find((s) => s.seat === 'UTG')).toMatchObject({ acting: true, folded: false, stack: STACK_BB });
    expect(view.seats.filter((s) => s.dealer).map((s) => s.seat)).toEqual(['BTN']);
  });

  it('adds up an open, a re-raise and the assumed folds', () => {
    const view = tableFor(source6, 'ffrr');
    expect(putOf(view, 'CO')).toBe(2.5);
    expect(putOf(view, 'BTN')).toBe(7.5);
    expect(view.seats.find((s) => s.seat === 'BTN')!.stack).toBe(92.5);
    expect(view.pot).toBe(2.5 + 7.5 + 0.5 + 1);
    expect(view.seats.filter((s) => s.folded).map((s) => s.seat)).toEqual(['UTG', 'HJ', 'SB', 'BB']);
    expect(view.seats.find((s) => s.acting)!.seat).toBe('CO');
  });

  it('matches a call to the highest bet and an all-in to the stack', () => {
    expect(putOf(tableFor(source6, 'ffrrc'), 'CO')).toBe(7.5);
    const allin = tableFor(source6, 'ffrra');
    expect(putOf(allin, 'CO')).toBe(STACK_BB);
    expect(allin.seats.find((x) => x.seat === 'BTN')!.acting).toBe(true);
  });

  it('raises the small blind from its posted half blind', () => {
    const view = tableFor(source6, 'ffffr');
    expect(putOf(view, 'SB')).toBe(3);
    expect(view.pot).toBe(3 + 1);
  });

  it('says who put in what, the pot and who acts', () => {
    const { summary } = tableFor(source6, 'ffr');
    expect(summary).toContain('Cutoff: raised to 2.5 big blinds, 2.5 big blinds in front, 97.5 big blinds behind.');
    expect(summary).toContain('Button, has the dealer button: has not acted');
    expect(summary).toContain('Pot 4 big blinds. Button is to act.');
  });

  it('keeps the pot equal to the chips in front for every walkable line', () => {
    const visit = (src: WalkSource, line: WalkAction[], state: WalkState) => {
      const view = tableView(src, state);
      expect(view.pot).toBeCloseTo(view.seats.reduce((n, s) => n + s.put, 0), 9);
      expect(view.seats.every((s) => s.stack >= 0 && s.stack + s.put === STACK_BB)).toBe(true);
      for (const option of state.options.filter((o) => o.enabled)) {
        const next = [...line, option.action];
        visit(src, next, walkLine(src, next));
      }
    };
    visit(source6, [], walkLine(source6, []));
  });
});
