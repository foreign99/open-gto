import { describe, expect, it } from 'vitest';
import { secondRunLine, valueGapSentence } from '../src/components/spots/AnswerNumbers';
import { gradeSentence } from '../src/components/spots/SpotReveal';
import { bbText, getSpot, namedOptions, potShareWords, SPOTS, variationsOf } from '../src/lib/spots';
import type { SpotOption } from '@schema/spots.types';

const spot = (id: string) => {
  const found = getSpot(id);
  if (!found) throw new Error(id);
  return found;
};

const option = (over: Partial<SpotOption>): SpotOption => ({ label: 'x', action: 'x', type: 'bet', amountBb: 0, pctPot: null, ...over });

describe('bet sizes by their share of the pot', () => {
  it('names the usual sizes', () => {
    expect(potShareWords(33.09)).toBe('a third of the pot');
    expect(potShareWords(65.97)).toBe('two thirds of the pot');
    expect(potShareWords(67)).toBe('two thirds of the pot');
    expect(potShareWords(75.09)).toBe('three quarters of the pot');
    expect(potShareWords(125)).toBe('one and a quarter times the pot');
  });
  it('gives a size with no name as a whole percentage', () => {
    expect(potShareWords(40.4)).toBe('40% of the pot');
  });
  it('writes big blinds to one place', () => {
    expect(bbText(1.82)).toBe('1.8 bb');
    expect(bbText(4.13)).toBe('4.1 bb');
    expect(bbText(4.55)).toBe('4.6 bb');
    expect(bbText(6.03)).toBe('6 bb');
  });
});

describe('answer names', () => {
  it('puts the pot share first and the amount second', () => {
    const names = namedOptions(spot('ak-top-pair').question.options, 5.5).map((entry) => entry.text);
    expect(names).toEqual(['Check', 'Bet a third of the pot (1.8 bb)', 'Bet three quarters of the pot (4.1 bb)']);
  });
  it('names calls, raises and the all-in by amount', () => {
    expect(namedOptions(spot('flush-draw-facing-bet').question.options, 7.32).map((entry) => entry.text)).toEqual([
      'Fold',
      'Call 1.8 bb',
      'Raise to 4.6 bb',
    ]);
    const allin = namedOptions(spot('middle-pair-facing-turn-bet').question.options, 15.17).map((entry) => entry.text);
    expect(allin).toEqual(['Fold', 'Call 6 bb', 'All-in (95.7 bb)']);
  });
  it('works out the share from the pot when the content gives none', () => {
    const [bet] = namedOptions([option({ amountBb: 6.5, pctPot: null })], 6.5);
    expect(bet.text).toBe('Bet the pot (6.5 bb)');
    expect(bet.inSentence).toBe('bet the pot');
  });
  it('gives every answer of every node its own name, with no dash punctuation', () => {
    const nodes = SPOTS.spots.flatMap((entry) => [entry, ...variationsOf(entry)]);
    for (const node of nodes) {
      const names = namedOptions(node.question.options, node.potBb).map((entry) => entry.text);
      expect(new Set(names).size, names.join(' / ')).toBe(names.length);
      for (const name of names) expect(name).not.toMatch(/—|–|--|\d\.\d\d/);
    }
  });
});

describe('sentences use the same names', () => {
  it('the grade sentence names the pick and the top action without amounts', () => {
    expect(gradeSentence(spot('ak-top-pair'), 'Bet 4.13')).toBe(
      'You picked bet three quarters of the pot. The solve plays it 0% of the time. It plays bet a third of the pot most often, 99% of the time.',
    );
    expect(gradeSentence(spot('flush-draw-facing-bet'), 'Raise 4.55')).toMatch(/^You picked raise to 4\.6 bb\. /);
  });
  it('the value gap and second run lines use the names', () => {
    const entry = spot('ak-top-pair');
    const options = namedOptions(entry.question.options, entry.potBb);
    expect(valueGapSentence(options, entry.answer)).toMatch(/^Bet a third of the pot is worth [\d.]+ bb (more|less) than check\./);
    expect(secondRunLine(options, entry.answer)).toMatch(/^Check \d+%, Bet a third of the pot \d+%, Bet three quarters of the pot \d+%$/);
  });
});
