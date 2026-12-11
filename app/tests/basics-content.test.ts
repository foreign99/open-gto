import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { closeHands, mixedHands, raisePercent } from '@schema/chart-hands';
import type { ChoiceQuestion, Lesson, LessonQuestion, LessonStep } from '@schema/lesson.types';
import {
  ALL_CANONICAL_HANDS,
  DEFAULT_OPEN_SIZE_BB,
  getSeatsForFormat,
  type PreflopChart,
  type PreflopDataset,
  type Seat,
  type TableFormat,
} from '@schema/preflop.types';
import { validateLesson } from '@schema/validate-lesson';
import { CHART_STATE_HELP, CLOSE_MARK_HELP } from '../src/components/learn/ChartLegend';
import { getLesson, ladderIds } from '../src/lib/basics';
import { findOpenChart } from '../src/lib/charts';
import { playersToAct } from '../src/lib/drill';
import { correctOptionIndex } from '../src/lib/lesson-answers';
import { BIG_BLIND_TEXT, SMALL_BLIND_TEXT } from '../src/lib/lesson-table';
import { handAt, openingPercentage, openingSeats, seatOpeningShares } from '../src/lib/preflop';
import { actionOrder, rightSeat, seatFullName } from '../src/lib/seat-rules';

/**
 * Pins every fact the two release 1 lessons state, against the rules of the game and the
 * shipped charts. If a chart update makes a sentence untrue, this fails and the text must change.
 */

const DATA = resolve(__dirname, '../src/data/preflop');
const loadDataset = (file: string): PreflopDataset => JSON.parse(readFileSync(resolve(DATA, file), 'utf8')) as PreflopDataset;
const SIX = loadDataset('cash-6max-100bb.json');
const NINE = loadDataset('cash-9max-100bb.json');
const isPlaceholder = (dataset: PreflopDataset) => dataset.isDevPlaceholder || dataset.source?.status === 'dev-placeholder';
/** Datasets a lesson may teach from: placeholders are never shown in a production build. */
const REAL = [SIX, NINE].filter((dataset) => !isPlaceholder(dataset));
const FORMATS: readonly TableFormat[] = ['6max', '9max'];

function lesson(id: string): Lesson {
  const found = getLesson(id);
  if (!found) throw new Error(`lesson ${id} is not shipped`);
  return found;
}

const stepNamed = (id: string, heading: string): LessonStep => {
  const step = lesson(id).steps.find((item) => item.heading === heading);
  if (!step) throw new Error(`no step "${heading}" in ${id}`);
  return step;
};

const questionAsking = (id: string, start: string): LessonQuestion => {
  const question = lesson(id).questions.pool.find((item) => item.ask.startsWith(start));
  if (!question) throw new Error(`no question "${start}" in ${id}`);
  return question;
};

function openChart(dataset: PreflopDataset, seat: Seat): PreflopChart {
  const chart = findOpenChart(dataset, seat, DEFAULT_OPEN_SIZE_BB);
  if (!chart) throw new Error(`no ${dataset.format} ${seat} chart`);
  return chart;
}

/** The seat `places` seats before `seat`, counting against the order of play. */
function seatBefore(format: TableFormat, seat: Seat, places: number): Seat {
  const seats = getSeatsForFormat(format);
  return seats[(seats.indexOf(seat) - places + seats.length) % seats.length];
}

describe('the shipped basics library', () => {
  it('has the two release 1 lessons in ladder order, both valid', () => {
    expect(ladderIds()).toEqual(['seats', 'chart']);
    for (const id of ladderIds()) expect(validateLesson(lesson(id)).errors).toEqual([]);
    expect(lesson('chart').needs).toEqual(['seats']);
  });

  it('labels both lessons as rules of the game, not solver output or guidance', () => {
    expect(lesson('seats').truth).toBe('rules');
    expect(lesson('chart').truth).toBe('rules');
  });
});

describe('lesson 1, seats and who acts when, against the rules of the game', () => {
  it('teaches the seats in their real order at both table sizes', () => {
    expect(getSeatsForFormat('6max')).toEqual(['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
    expect(getSeatsForFormat('9max')).toEqual(['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']);
    for (const format of FORMATS) {
      // "The cutoff is one seat before it and the hijack is two seats before it."
      expect(seatBefore(format, 'BTN', 1)).toBe('CO');
      expect(seatBefore(format, 'BTN', 2)).toBe('HJ');
      // "The small blind sits next to the button ... The big blind sits next along."
      expect(seatBefore(format, 'SB', 1)).toBe('BTN');
      expect(seatBefore(format, 'BB', 1)).toBe('SB');
      // "the first player to act is the one to the left of the big blind: under the gun"
      expect(seatBefore(format, 'UTG', 1)).toBe('BB');
    }
    // "the three seats between under the gun and the hijack are under the gun plus one, under the gun plus two and the lojack"
    const nine = getSeatsForFormat('9max');
    expect(nine.slice(nine.indexOf('UTG') + 1, nine.indexOf('HJ'))).toEqual(['UTG+1', 'UTG+2', 'LJ']);
    expect(['UTG+1', 'UTG+2', 'LJ'].map((seat) => seatFullName(seat as Seat))).toEqual([
      'Under the gun plus one',
      'Under the gun plus two',
      'Lojack',
    ]);
  });

  it('shows the blinds the text names: half a big blind and one big blind', () => {
    expect(SMALL_BLIND_TEXT).toBe('0.5 BB');
    expect(BIG_BLIND_TEXT).toBe('1 BB');
    const text = stepNamed('seats', 'The blinds').text;
    expect(text).toContain('puts in half a big blind');
    expect(text).toContain('puts in one big blind');
  });

  it('has the order of action the text describes, before and after the flop', () => {
    for (const format of FORMATS) {
      const before = actionOrder(format, 'preflop');
      expect(before[0]).toBe('UTG');
      expect(before.slice(-2)).toEqual(['SB', 'BB']);
      const after = actionOrder(format, 'postflop');
      expect(after[0]).toBe('SB');
      expect(after[1]).toBe('BB');
      expect(after.at(-1)).toBe('BTN');
    }
    expect(actionOrder('6max', 'postflop', ['BTN', 'BB'])).toEqual(['BB', 'BTN']);
  });

  it('computes each tap answer to the seat poker rules give, at both sizes', () => {
    const expected: Array<[string, Seat]> = [
      ['Tap the seat that acts first before the flop.', 'UTG'],
      ['Tap the seat that acts last after the flop.', 'BTN'],
      ['The button, the small blind and the big blind see the flop.', 'SB'],
      ['The hand ends. Where does the button go?', 'SB'],
    ];
    for (const [ask, seat] of expected) {
      const question = questionAsking('seats', ask);
      if (question.kind !== 'table-tap') throw new Error(ask);
      for (const format of FORMATS) expect(rightSeat(question.answer, format, question.table), `${ask} at ${format}`).toBe(seat);
    }
    const lojack = questionAsking('seats', 'Tap the lojack.');
    expect(lojack.formats).toEqual(['9max']);
    expect(seatBefore('9max', 'HJ', 1)).toBe('LJ');
  });

  it('counts three players behind the cutoff at both sizes, and the right option says 3', () => {
    const question = questionAsking('seats', 'You are in the cutoff.') as ChoiceQuestion;
    for (const format of FORMATS) {
      expect(playersToAct('CO', format)).toBe(3);
      expect(question.options[correctOptionIndex(question.options, question.answer, format)]).toBe('3');
    }
  });

  it('has hand-typed keys that agree with the seat rules', () => {
    const before = questionAsking('seats', 'Which seat is one before the button?') as ChoiceQuestion;
    for (const format of FORMATS) {
      const right = before.options[correctOptionIndex(before.options, before.answer, format)];
      expect(right).toBe(seatFullName(seatBefore(format, 'BTN', 1)));
    }
    const bigBlind = questionAsking('seats', 'You are the big blind.') as ChoiceQuestion;
    expect(bigBlind.options[correctOptionIndex(bigBlind.options, bigBlind.answer, '6max')]).toBe('Last');
    for (const format of FORMATS) {
      expect(actionOrder(format, 'preflop').at(-1)).toBe('BB');
      // "After the flop only the small blind acts before it."
      expect(actionOrder(format, 'postflop').indexOf('BB')).toBe(1);
    }
  });
});

describe('the charts the lessons teach from', () => {
  it('are solved at both table sizes, so the nine-player chart questions are checked too', () => {
    expect(REAL).toEqual([SIX, NINE]);
    const printed = seatOpeningShares(NINE, DEFAULT_OPEN_SIZE_BB);
    expect(printed.get('UTG')).toBe('13%');
    expect(printed.get('BTN')).toBe('44%');
  });
});

describe('lesson 1, the raise shares it describes, on the real six-player charts', () => {
  const shares = openShares(SIX);

  it('opens more hands the later the seat acts up to the button, and under the gun opens the fewest', () => {
    // The small blind is left out of the run: in the r03 charts it raises 43.2% against the button's 43.9%.
    const seats = openingSeats('6max').filter((seat) => seat !== 'SB');
    for (let index = 1; index < seats.length; index += 1) {
      expect(shares.get(seats[index])!, `${seats[index]} after ${seats[index - 1]}`).toBeGreaterThan(shares.get(seats[index - 1])!);
    }
    for (const seat of openingSeats('6max').filter((item) => item !== 'UTG')) {
      expect(shares.get(seat)!, seat).toBeGreaterThan(shares.get('UTG')!);
    }
  });

  it('has the button raise more than twice as many hands as under the gun', () => {
    const ratio = shares.get('BTN')! / shares.get('UTG')!;
    expect(ratio).toBeGreaterThan(2);
    // The text says "more than twice", so the gap must not have grown to nearly three times.
    expect(ratio).toBeLessThan(3);
    // What the table prints for the two seats.
    const printed = seatOpeningShares(SIX, DEFAULT_OPEN_SIZE_BB);
    expect(printed.get('UTG')).toBe('17%');
    expect(printed.get('BTN')).toBe('44%');
  });

  it('types no share into the lesson text', () => {
    for (const step of lesson('seats').steps) expect(step.text).not.toMatch(/\d+%/);
  });

  it('prints the six-player shares its text names, whatever table size the player uses', () => {
    // At nine seats the player's own table would show nine-seat shares, and "more than twice
    // as many" would understate the gap there (UTG 13%, BTN 44%).
    const step = stepNamed('seats', 'Why it matters');
    expect(step.text).toContain('six-player charts');
    expect(step.kind === 'text' ? step.table?.format : step.kind).toBe('6max');
  });
});

function openShares(dataset: PreflopDataset): Map<Seat, number> {
  return new Map(openingSeats(dataset.format).map((seat) => [seat as Seat, openingPercentage(openChart(dataset, seat))]));
}

describe('lesson 2, how to read a chart, against the grid and the shipped charts', () => {
  it('has 169 hands: pairs on the diagonal, suited above, offsuit below, higher card first', () => {
    expect(ALL_CANONICAL_HANDS).toHaveLength(169);
    const order = 'AKQJT98765432';
    for (let row = 0; row < 13; row += 1) {
      for (let col = 0; col < 13; col += 1) {
        const hand = handAt(row, col);
        if (row === col) expect(hand).toHaveLength(2);
        else expect(hand.endsWith(row < col ? 's' : 'o')).toBe(true);
        expect(order.indexOf(hand[0])).toBeLessThanOrEqual(order.indexOf(hand[1]));
      }
    }
    expect(handAt(0, 0)).toBe('AA');
    expect(handAt(12, 12)).toBe('22');
  });

  it('reuses the Learn legend sentences word for word', () => {
    const [redAndDark, partRed] = CHART_STATE_HELP.split('. ').map((part, index, all) => (index < all.length - 1 ? `${part}.` : part));
    expect(stepNamed('chart', 'Red and blue').text).toContain(redAndDark);
    expect(stepNamed('chart', 'Part red').text).toContain(partRed);
    expect(stepNamed('chart', 'The white dot').text).toContain(CLOSE_MARK_HELP);
  });

  it('links the last step to About these charts, which it names', () => {
    const step = stepNamed('chart', 'What a chart does not cover');
    expect(step.kind === 'text' && step.link).toBe('about-charts');
    expect(step.text).toContain('About these charts');
  });

  it('raises a pair of aces and folds seven two offsuit on every seat of every real chart', () => {
    for (const dataset of REAL) {
      for (const seat of openingSeats(dataset.format)) {
        for (const chart of dataset.charts.filter((item) => item.situation === 'open' && item.heroSeat === seat)) {
          expect(raisePercent(chart.hands.AA), `${seat} ${chart.openSizeBb} AA`).toBe(100);
          expect(raisePercent(chart.hands['72o']), `${seat} ${chart.openSizeBb} 72o`).toBe(0);
        }
      }
    }
  });

  it('raises to 2.5 big blinds, or 3 from the small blind, in a 100 big blind cash game', () => {
    expect(DEFAULT_OPEN_SIZE_BB).toBe(2.5);
    for (const dataset of REAL) {
      expect(dataset.stackBb).toBe(100);
      expect(dataset.gameType).toBe('cash');
      for (const seat of openingSeats(dataset.format)) {
        expect(openChart(dataset, seat).raiseLabel).toBe(seat === 'SB' ? 'Raise to 3bb' : 'Raise to 2.5bb');
      }
    }
  });

  it('has a few mixed hands and some close hands on the cutoff chart, close ones among the all red and all dark', () => {
    const hands = openChart(SIX, 'CO').hands;
    expect(mixedHands(hands).length).toBeGreaterThanOrEqual(1);
    // "This is the cutoff's chart. Look closely, because mixed cells are rare."
    const MIXED_HANDS: Record<string, number> = { UTG: 12, HJ: 11, CO: 5, BTN: 8, SB: 6 };
    for (const seat of openingSeats('6max')) expect(mixedHands(openChart(SIX, seat).hands).length, seat).toBe(MIXED_HANDS[seat]);
    const close = closeHands(hands);
    expect(close.some((hand) => raisePercent(hands[hand]) >= 95)).toBe(true);
    expect(close.some((hand) => raisePercent(hands[hand]) <= 5)).toBe(true);
  });

  it('grows the red from under the gun to the button', () => {
    for (const dataset of REAL) {
      const shares = openShares(dataset);
      const seats = openingSeats(dataset.format).filter((seat) => seat !== 'SB');
      for (let index = 1; index < seats.length; index += 1) {
        expect(shares.get(seats[index])!).toBeGreaterThan(shares.get(seats[index - 1])!);
      }
    }
  });

  it('has hand-typed keys that match what the chart and the legend say', () => {
    const half = questionAsking('chart', 'A cell is half red.') as ChoiceQuestion;
    expect(half.options[correctOptionIndex(half.options, half.answer, '6max')]).toBe('The chart raises it about half the time');
    const mark = questionAsking('chart', 'What does the white dot mean?') as ChoiceQuestion;
    const pick = mark.options[correctOptionIndex(mark.options, mark.answer, '6max')];
    expect(CLOSE_MARK_HELP).toContain(pick.toLowerCase());
    const raised = questionAsking('chart', 'Someone raised before you.') as ChoiceQuestion;
    expect(raised.options[correctOptionIndex(raised.options, raised.answer, '6max')]).toBe('No');
  });
});
