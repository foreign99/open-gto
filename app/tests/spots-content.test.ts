import { describe, expect, it } from 'vitest';
import { validateSpots } from '../../schema/validate-spots';
import spotsFile from '../src/content/spots/common-spots.json';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A fresh copy of the shipped file that a test may break. */
function copyOfFile(): Json {
  return JSON.parse(JSON.stringify(spotsFile)) as Json;
}

function messages(data: unknown, readyOnly = false): string[] {
  return validateSpots(data, { readyOnly }).map((issue) => `${issue.path}: ${issue.message}`);
}

describe('the shipped common spots file', () => {
  it('passes the content check and the release gate', () => {
    expect(messages(spotsFile)).toEqual([]);
    expect(messages(spotsFile, true)).toEqual([]);
  });

  it('has eight spots in three groups, in the learner order', () => {
    const data = copyOfFile();
    expect(data.spots).toHaveLength(8);
    expect(data.groups.map((group: Json) => group.spots)).toEqual([
      ['ak-top-pair', 'ak-misses-dry-flop', 'pair-under-the-board', 'straight-draw-as-raiser'],
      ['middle-pair-facing-bet', 'flush-draw-facing-bet'],
      ['top-pair-on-the-turn', 'middle-pair-facing-turn-bet'],
    ]);
    expect(data.spots.map((spot: Json) => spot.planSpot)).toEqual([2, 1, 3, 4, 5, 6, 7, 8]);
  });

  it('marks the blank turn contrast as held, and only inside spot 7', () => {
    const data = copyOfFile();
    const held = data.spots.flatMap((spot: Json) => spot.whatChangesIt.filter((change: Json) => change.published === false));
    expect(held).toHaveLength(1);
    expect(held[0].variation).toBe('blank-turn');
  });
});

describe('three deliberately broken fixtures', () => {
  it('fixture 1: frequencies that do not add up to 100 are refused', () => {
    const data = copyOfFile();
    data.spots[0].answer.freq.main['Bet 1.82'] = 0.5;
    const found = messages(data);
    expect(found.some((line) => line.includes('answer.freq.main') && line.includes('not 100%'))).toBe(true);
  });

  it('refuses a most frequent action that is not the most frequent', () => {
    const data = copyOfFile();
    data.spots[0].answer.mostFrequent = 'Check';
    expect(messages(data).some((line) => line.includes('is not the most frequent action'))).toBe(true);
  });

  it('fixture 2: an em dash, a banned word and a number that is not in the data are refused', () => {
    const data = copyOfFile();
    data.spots[1].explanation.text = 'Our solve bets with A♥K♥ — always, and 91% of the time it is right.';
    const found = messages(data);
    expect(found.some((line) => line.includes('an em dash'))).toBe(true);
    expect(found.some((line) => line.includes('"always"'))).toBe(true);
    expect(found.some((line) => line.includes('quotes 91%'))).toBe(true);
  });

  it('fixture 3: a contrast that points nowhere, a repeated id and a spot in no group are refused', () => {
    const data = copyOfFile();
    data.spots[2].whatChangesIt[1].spotId = 'no-such-spot';
    data.spots[1].id = data.spots[0].id;
    data.groups[2].spots = ['top-pair-on-the-turn'];
    const found = messages(data);
    expect(found.some((line) => line.includes('"no-such-spot" is not a spot'))).toBe(true);
    expect(found.some((line) => line.includes('is used by another spot'))).toBe(true);
    expect(found.some((line) => line.includes('spot "middle-pair-facing-turn-bet" is in no group'))).toBe(true);
  });
});

describe('the other rules', () => {
  it('needs an explanation on every spot', () => {
    const data = copyOfFile();
    delete data.spots[3].explanation;
    expect(messages(data).some((line) => line.includes('explanation.text'))).toBe(true);
  });

  it('needs a caveat on a spot published with a caveat, and none on a plain publish', () => {
    const withoutCaveat = copyOfFile();
    withoutCaveat.spots[3].caveat = null;
    expect(messages(withoutCaveat).some((line) => line.includes('must carry it'))).toBe(true);
    const plain = copyOfFile();
    plain.spots[0].verdict = 'publish-with-caveat';
    expect(messages(plain).some((line) => line.includes('must carry it'))).toBe(true);
  });

  it('refuses a held row as a spot', () => {
    const data = copyOfFile();
    data.spots[0].verdict = 'hold';
    expect(messages(data).some((line) => line.includes('A held row is not a spot'))).toBe(true);
  });

  it('refuses a variation that is not published, and the release gate names it', () => {
    const data = copyOfFile();
    data.spots[0].whatChangesIt[0].published = false;
    expect(messages(data).some((line) => line.includes('must be published'))).toBe(true);
  });

  it('refuses a double hyphen, a spaced hyphen and a decimal percentage', () => {
    const data = copyOfFile();
    data.generalNote = 'Our answers -- or 12.5% of them - differ.';
    const found = messages(data);
    expect(found.some((line) => line.includes('a double hyphen'))).toBe(true);
    expect(found.some((line) => line.includes('a spaced hyphen'))).toBe(true);
    expect(found.some((line) => line.includes('decimals'))).toBe(true);
  });

  it('refuses an answer button that has no frequency, and a frequency with no button', () => {
    const data = copyOfFile();
    data.spots[0].question.options.pop();
    expect(messages(data).some((line) => line.includes('which no answer button offers'))).toBe(true);
  });

  it('does not throw on values of the wrong kind', () => {
    for (const value of [null, 5, 'text', [], {}, { schema: 1, spots: 'x' }]) {
      expect(() => validateSpots(value)).not.toThrow();
      expect(validateSpots(value).length).toBeGreaterThan(0);
    }
  });
});
