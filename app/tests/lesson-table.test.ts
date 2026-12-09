import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { LessonTable } from '@schema/lesson.types';
import type { Seat } from '@schema/preflop.types';
import { FeltContent, LessonTableView } from '../src/components/lesson/LessonTable';
import {
  buildSeatViews,
  foldedSeats,
  legendSeats,
  namedSeats,
  parseCard,
  potText,
  resolveFormat,
  seatAriaLabel,
  tableSummary,
  type TableModelInput,
} from '../src/lib/lesson-table';

const SHARES = new Map<Seat, string>([
  ['UTG', '22%'],
  ['HJ', '26%'],
  ['CO', '33%'],
  ['BTN', '44%'],
  ['SB', '44%'],
]);

function input(table: Partial<LessonTable>, change: Partial<TableModelInput> = {}): TableModelInput {
  return { table: { format: 'player', ...table }, format: '6max', answered: false, showFigures: true, ...change };
}

const viewOf = (model: TableModelInput, seat: Seat) => buildSeatViews(model).find((view) => view.seat === seat)!;

describe('which seats are named', () => {
  it('names every seat unless the table says otherwise', () => {
    expect(namedSeats({ format: 'player' }, '6max', false).size).toBe(6);
    expect(namedSeats({ format: 'player' }, '9max', false).size).toBe(9);
    expect(namedSeats({ format: 'player', named: 'all' }, '6max', false).size).toBe(6);
  });

  it('names no seat for an empty list, and only the listed seats otherwise', () => {
    expect([...namedSeats({ format: 'player', named: [] }, '6max', false)]).toEqual([]);
    expect([...namedSeats({ format: 'player', named: ['BTN', 'SB'] }, '6max', false)]).toEqual(['BTN', 'SB']);
  });

  it('adds the seats named by a right answer only once the step is answered', () => {
    const table: LessonTable = { format: 'player', named: ['BTN'], namedOnRight: ['SB', 'BB'] };
    expect([...namedSeats(table, '6max', false)]).toEqual(['BTN']);
    expect([...namedSeats(table, '6max', true)].sort()).toEqual(['BB', 'BTN', 'SB']);
    expect(namedSeats({ ...table, namedOnRight: 'all' }, '9max', true).size).toBe(9);
  });

  it('prints a question mark for an unnamed seat and describes it by its place', () => {
    const model = input({ show: ['dealer'], named: [] });
    const unnamed = viewOf(model, 'BB');
    expect(unnamed.named).toBe(false);
    expect(seatAriaLabel(unnamed, '6max')).toBe('Seat 2 places to the left of the D marker');
  });

  it('never gives the answer away in the name of a seat before it is answered', () => {
    for (const format of ['6max', '9max'] as const) {
      const model = input({ show: ['dealer', 'blinds'], named: [], namedOnRight: ['BTN'] }, { format });
      for (const view of buildSeatViews(model)) {
        const label = seatAriaLabel(view, format);
        expect(label).not.toMatch(/right answer|wrong|acts number/);
        expect(label).not.toContain(`${view.seat} (`);
      }
    }
  });

  it('names a seat in full once it is named', () => {
    expect(seatAriaLabel(viewOf(input({}), 'CO'), '6max')).toBe('CO (cutoff)');
    expect(seatAriaLabel(viewOf(input({}, { format: '9max' }), 'UTG+1'), '9max')).toBe('UTG+1 (under the gun plus one)');
  });
});

describe('captions on the seats', () => {
  it('holds the blinds back until they are allowed, then prints them', () => {
    const held = input({ show: ['blinds'] }, { showFigures: false });
    expect(viewOf(held, 'SB').caption).toBeUndefined();
    expect(potText(held.table, false)).toBeUndefined();
    const shown = input({ show: ['blinds'] });
    expect(viewOf(shown, 'SB').caption).toBe('0.5 BB');
    expect(viewOf(shown, 'BB').caption).toBe('1 BB');
    expect(viewOf(shown, 'BTN').caption).toBeUndefined();
    expect(potText(shown.table, true)).toBe('Pot 1.5 BB');
    expect(potText({ format: 'player' }, true)).toBeUndefined();
  });

  it('prints the raise share from the chart and says there is no chart for the big blind', () => {
    const model = input({ show: ['shares'] }, { shares: SHARES });
    expect(viewOf(model, 'UTG').caption).toBe('22%');
    expect(viewOf(model, 'BTN').caption).toBe('44%');
    expect(viewOf(model, 'BB').caption).toBe('no chart');
    expect(seatAriaLabel(viewOf(model, 'UTG'), '6max')).toBe('UTG (under the gun), raises 22% of hands');
    expect(viewOf(input({ show: ['shares'] }), 'UTG').caption).toBeUndefined();
  });

  it('marks the hero and folds the seats before the hero', () => {
    const model = input({ hero: 'CO' });
    expect(viewOf(model, 'CO').caption).toBe('You');
    expect(viewOf(model, 'CO').hero).toBe(true);
    expect(viewOf(model, 'UTG').folded).toBe(true);
    expect(viewOf(model, 'UTG').caption).toBe('Fold');
    expect(viewOf(model, 'BTN').folded).toBe(false);
    expect(seatAriaLabel(viewOf(model, 'HJ'), '6max')).toBe('HJ (hijack), folded');
  });

  it('draws the seats outside inHand folded, even before the hero', () => {
    const table: LessonTable = { format: 'player', inHand: ['BTN', 'SB', 'BB'] };
    expect([...foldedSeats(table, '6max')].sort()).toEqual(['CO', 'HJ', 'UTG']);
    expect(foldedSeats({ format: 'player' }, '6max').size).toBe(0);
    expect(foldedSeats({ format: 'player', hero: 'UTG' }, '6max').size).toBe(0);
  });
});

describe('order, marks and the legend', () => {
  it('numbers the seats that have been reached, and says so in their names', () => {
    const model = input({}, { order: ['UTG', 'HJ'], lit: ['HJ'] });
    expect(viewOf(model, 'UTG').order).toBe(1);
    expect(viewOf(model, 'HJ').order).toBe(2);
    expect(viewOf(model, 'HJ').lit).toBe(true);
    expect(viewOf(model, 'CO').order).toBeUndefined();
    expect(seatAriaLabel(viewOf(model, 'HJ'), '6max')).toBe('HJ (hijack), acts number 2');
  });

  it('puts the right and wrong marks in the name', () => {
    const marks = new Map<Seat, 'right' | 'wrong'>([['CO', 'right'], ['BB', 'wrong']]);
    const model = input({}, { marks });
    expect(seatAriaLabel(viewOf(model, 'CO'), '6max')).toBe('CO (cutoff), right answer');
    expect(seatAriaLabel(viewOf(model, 'BB'), '6max')).toBe('BB (big blind), your answer, wrong');
  });

  it('lists the named seats for the legend, in table order', () => {
    const model = input({ named: ['SB', 'BTN'] });
    expect(legendSeats(buildSeatViews(model))).toEqual(['BTN', 'SB']);
  });

  it('describes the whole table as one picture', () => {
    const text = tableSummary(buildSeatViews(input({})), '6max', 'Order: under the gun');
    expect(text.startsWith('Table with 6 seats. UTG (under the gun). HJ (hijack).')).toBe(true);
    expect(text.endsWith('BB (big blind). Order: under the gun')).toBe(true);
  });

  it('resolves the table size and reads cards', () => {
    expect(resolveFormat('player', '9max')).toBe('9max');
    expect(resolveFormat('6max', '9max')).toBe('6max');
    expect(parseCard('Qs')).toEqual({ rank: 'Q', suit: 's' });
    expect(parseCard('7d')).toEqual({ rank: '7', suit: 'd' });
    expect(parseCard('Qx')).toBeNull();
    expect(parseCard('Q')).toBeNull();
  });
});

describe('the table on screen', () => {
  const render = (props: Partial<Parameters<typeof LessonTableView>[0]> & { named?: Seat[]; format?: '6max' | '9max' }) => {
    const format = props.format ?? '6max';
    const views = buildSeatViews(input({ show: ['dealer'], named: props.named }, { format, answered: false, showFigures: true }));
    return renderToStaticMarkup(
      createElement(LessonTableView, { views, format, label: 'Seats at the table', dealer: true, ...props }),
    );
  };
  const buttons = (html: string) => html.match(/<button /g)?.length ?? 0;

  it('is one picture, with the whole table in its description, when nothing can be tapped', () => {
    const html = render({});
    expect(html).toContain('role="img"');
    expect(html).toContain('aria-label="Seats at the table. Table with 6 seats.');
    expect(buttons(html)).toBe(0);
  });

  it('is a labelled group of buttons, one per seat, when seats can be tapped', () => {
    for (const format of ['6max', '9max'] as const) {
      const html = render({ format, named: [], picking: { onPick: () => undefined, locked: false } });
      expect(html).toContain('role="group"');
      expect(html).toContain('aria-label="Seats at the table"');
      expect(buttons(html)).toBe(format === '6max' ? 6 : 9);
      expect(html).toContain('data-seats="' + (format === '6max' ? 6 : 9) + '"');
    }
  });

  it('has one tab stop, and not a radio group that answers on arrow keys', () => {
    const html = render({ picking: { onPick: () => undefined, locked: false } });
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html.match(/tabindex="-1"/g)).toHaveLength(5);
    expect(html).not.toContain('type="radio"');
    expect(html).toContain('Use the arrow keys to move between seats. Press Space or Enter to choose a seat.');
    expect(html).toContain('aria-describedby=');
  });

  it('names unnamed seats by place and never by name', () => {
    const html = render({ named: [], picking: { onPick: () => undefined, locked: false } });
    expect(html).toContain('aria-label="Seat with the D marker"');
    expect(html).toContain('aria-label="Seat 3 places to the left of the D marker"');
    for (const name of ['UTG', 'HJ', 'CO', 'SB', 'BB']) expect(html).not.toContain(`aria-label="${name} (`);
  });

  it('locks the seats with aria-disabled, not disabled, so focus stays put', () => {
    const html = render({ picking: { onPick: () => undefined, locked: true } });
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(6);
    expect(html).not.toMatch(/ disabled=/);
  });

  it('draws a folded seat as a picture, still named, that cannot be tapped', () => {
    const views = buildSeatViews(input({ inHand: ['BTN', 'SB', 'BB'] }));
    const html = renderToStaticMarkup(
      createElement(LessonTableView, { views, format: '6max', label: 'Seats', dealer: false, picking: { onPick: () => undefined, locked: false } }),
    );
    expect(buttons(html)).toBe(3);
    expect(html).toContain('aria-label="UTG (under the gun), folded"');
  });

  it('shows the D disc only when asked, and the legend only when asked', () => {
    const views = buildSeatViews(input({}));
    const draw = (dealer: boolean, legend: boolean) =>
      renderToStaticMarkup(createElement(LessonTableView, { views, format: '6max', label: 'Seats', dealer, legend }));
    expect(draw(true, false)).toContain('seat-table-dealer');
    expect(draw(false, false)).not.toContain('seat-table-dealer');
    expect(draw(false, false)).not.toContain('Seat names');
    expect(draw(false, true)).toContain('aria-label="Seat names"');
    expect(draw(false, true)).toContain('Under the gun');
  });

  it('shows the pot and the board on the felt', () => {
    const html = renderToStaticMarkup(createElement(FeltContent, { pot: 'Pot 1.5 BB', board: ['Qs', '7d', '2c'] }));
    expect(html).toContain('Pot 1.5 BB');
    expect(html).toContain('aria-label="Board: 3 cards"');
    expect(html).toContain('Queen of spades');
    expect(html).toContain('Seven of diamonds');
    expect(renderToStaticMarkup(createElement(FeltContent, {}))).toBe('');
  });
});
