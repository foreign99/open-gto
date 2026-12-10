import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FrequencyBar } from '../src/components/spots/FrequencyBar';
import { getSpot, namedOptions, ROUNDING_NOTE, roundedFiguresMissHundred } from '../src/lib/spots';

const OPTIONS = [{ action: 'Check' }, { action: 'Bet' }, { action: 'Raise' }];

function markup(id: string): string {
  const spot = getSpot(id);
  if (!spot) throw new Error(id);
  const options = namedOptions(spot.question.options, spot.potBb);
  return renderToStaticMarkup(createElement(FrequencyBar, { options, freq: spot.answer.freq.main, name: 'How often' }));
}

describe('rounded figures note', () => {
  it('is wanted when the whole numbers add up to 99', () => {
    expect(roundedFiguresMissHundred(OPTIONS, { Check: 0.335, Bet: 0.335, Raise: 0.33 })).toBe(true);
  });
  it('is wanted when the whole numbers add up to 101', () => {
    expect(roundedFiguresMissHundred(OPTIONS, { Check: 0.505, Bet: 0.255, Raise: 0.245 })).toBe(true);
  });
  it('is not wanted when they add up to 100', () => {
    expect(roundedFiguresMissHundred(OPTIONS, { Check: 0.5, Bet: 0.3, Raise: 0.2 })).toBe(false);
  });
  it('treats a missing action as zero', () => {
    expect(roundedFiguresMissHundred(OPTIONS, { Check: 0.4, Bet: 0.6 })).toBe(false);
  });
  it('uses plain wording', () => {
    expect(ROUNDING_NOTE).toBe('Rounded figures may not add up to 100.');
  });
  it('shows under the list of the spot that rounds to 99 and not under one that rounds to 100', () => {
    expect(markup('straight-draw-as-raiser')).toContain(ROUNDING_NOTE);
    expect(markup('ak-top-pair')).not.toContain(ROUNDING_NOTE);
  });
});
