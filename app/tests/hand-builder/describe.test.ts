import { describe, expect, it } from 'vitest';
import { actionLine, bb, dateLabel, moneyText, namerFor, resultText } from '../../src/lib/hand-builder/describe';
import { cardFromKeys, cardLabel, cardsLabel, PICKER_CARDS } from '../../src/lib/hand-builder/cards';
import { layoutFor, longName, seatNamed } from '../../src/lib/hand-builder/layout';
import { replayHand, streetsOf } from '../../src/lib/hands';
import { draftHand, handSetupOf, playOf } from '../../src/lib/hand-builder/entry';
import { HAND_A, play, setupAt } from './helpers';

describe('action text', () => {
  const entry = play(setupAt(6, ['Ah', 'Kd']), HAND_A);
  const run = playOf(entry)!;
  const namer = namerFor(layoutFor(6).names);
  const line = (index: number, short = false) => {
    const step = run.steps[index];
    if (step.kind !== 'action') throw new Error('not an action');
    return actionLine(run.states[index], step.action, namer, short);
  };

  it('names the pot before the bet and the share of it', () => {
    expect(line(run.steps.length - 2)).toBe('Big blind bets 6.8 into 9.1 (75% of the pot)');
    expect(line(run.steps.length - 2, true)).toBe('BB bets 6.8');
  });

  it('says what a call costs and a raise goes to', () => {
    expect(line(3)).toBe('Button raises to 2.5');
    expect(line(5)).toBe('Big blind calls 1.5');
    expect(line(0)).toBe('Under the gun folds');
  });

  it('formats money without trailing zeros in big blinds, chips, and dollars', () => {
    expect(bb(2270)).toBe('22.7 BB');
    expect(bb(900)).toBe('9 BB');
    expect(moneyText(43000, 'usd')).toBe('$430');
    expect(moneyText(250000, 'chips')).toBe('2,500 chips');
    const hand = draftHand(entry, { id: 'usd1', title: '', notes: '', tags: [], now: '2026-12-09T00:00:00.000Z' })!;
    expect(resultText({ ...hand, game: { ...hand.game, unit: 'chips', currency: 'USD' } }, 4500)).toBe('Won $45');
    expect(resultText({ ...hand, game: { ...hand.game, unit: 'chips' } }, -150000)).toBe('Lost 1,500 chips');
  });

  it('formats action lines in dollars and chips', () => {
    const step = run.steps[3];
    if (step.kind !== 'action') throw new Error('not an action');
    expect(actionLine(run.states[3], step.action, namer, true, 'usd')).toBe('BTN raises to $2.50');
    expect(actionLine(run.states[3], step.action, namer, true, 'chips')).toBe('BTN raises to 2.5');
  });

  it('replays the saved record to the same steps', () => {
    const hand = draftHand(entry, { id: 'a', title: '', notes: '', tags: [], now: '2026-12-09T00:00:00.000Z' })!;
    const replay = replayHand({ ...handSetupOf(entry.setup), streets: streetsOf(run.steps) });
    expect(replay.error).toBeNull();
    expect(replayHand(hand).steps).toHaveLength(run.steps.length);
  });
});

describe('dates, cards and seats', () => {
  it('writes a date for people and leaves other text alone', () => {
    expect(dateLabel('2026-12-09')).toBe('9 Dec 2026');
    expect(dateLabel('soon')).toBe('soon');
  });

  it('labels cards with suit symbols', () => {
    expect(cardLabel('Ah')).toBe('A♥');
    expect(cardsLabel(['Ah', 'Kd'])).toBe('A♥ K♦');
  });

  it('lists 52 different cards in picker order', () => {
    expect(PICKER_CARDS).toHaveLength(52);
    expect(new Set(PICKER_CARDS).size).toBe(52);
    expect(PICKER_CARDS[0]).toBe('As');
    expect(PICKER_CARDS[13]).toBe('Ah');
  });

  it('reads typed rank and suit', () => {
    expect(cardFromKeys('a', 'h')).toBe('Ah');
    expect(cardFromKeys('t', 'D')).toBe('Td');
    expect(cardFromKeys('1', 's')).toBe('Ts');
    expect(cardFromKeys('x', 'h')).toBeNull();
    expect(cardFromKeys('a', 'x')).toBeNull();
  });

  it('puts the button on the last seat and names every seat', () => {
    const six = layoutFor(6);
    expect(six.button).toBe(6);
    expect(six.order).toEqual([3, 4, 5, 6, 1, 2]);
    expect(Object.values(six.names)).toEqual(['SB', 'BB', 'UTG', 'HJ', 'CO', 'BTN']);
    expect(seatNamed(six, 'BTN')).toBe(6);
    expect(seatNamed(six, 'nope')).toBeNull();
    const nine = layoutFor(9);
    expect(nine.order).toHaveLength(9);
    expect(nine.names[3]).toBe('UTG');
    expect(longName('UTG+1')).toBe('Under the gun plus one');
    expect(longName('???')).toBe('???');
  });
});
