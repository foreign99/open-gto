import { describe, expect, it } from 'vitest';
import { formatAsOf, plainNumber, validateWorkDone, WORK_DONE_BLOCKS } from '../../schema/validate-work-done';
import file from '../src/content/work-done.json';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function copyOfFile(): Json {
  return JSON.parse(JSON.stringify(file)) as Json;
}

function messages(data: unknown): string[] {
  return validateWorkDone(data).map((issue) => `${issue.path}: ${issue.message}`);
}

describe('the shipped work-done file', () => {
  it('passes the check', () => {
    expect(messages(file)).toEqual([]);
  });

  it('has the five blocks in order, with 4, 5, 1, 4 and 3 figures', () => {
    expect(file.blocks.map((block) => block.id)).toEqual(WORK_DONE_BLOCKS.map(([id]) => id));
    expect(file.blocks.map((block) => block.figures.length)).toEqual([4, 5, 1, 4, 3]);
  });

  it('is dated 10 December 2026 and says so in the note', () => {
    expect(file.asOf).toBe('2026-12-10');
    expect(file.includes.paragraphs.at(-1)).toBe('Figures as of 10 December 2026.');
  });

  it('holds the measured figures exactly', () => {
    const values = file.blocks.flatMap((block) => block.figures.map((figure) => figure.value));
    for (const value of ['8,927', '1,508,663', '150,684', '25,465,596', '8,610 seconds', '9,623', '400', '214.8 hours', '157+', '67', '11,323']) {
      expect(values).toContain(value);
    }
    expect(file.blocks[2].figures[0].text).toContain('315,002,480,000');
  });

  it('marks only the 315 billion total as calculated', () => {
    const calculated = file.blocks.flatMap((block) => block.figures).filter((figure) => figure.kind === 'calculated');
    expect(calculated.map((figure) => figure.value)).toEqual(['About 315 billion']);
  });

  it('gives the abbreviated values a full text for screen readers', () => {
    const spoken = file.blocks.flatMap((block) => block.figures).flatMap((figure) => ('spoken' in figure ? [figure.spoken] : []));
    expect(spoken).toEqual(['8,610 seconds, about 2 hours 24 minutes', 'About 315 billion, exactly 315,002,480,000', 'at least 157']);
  });
});

describe('validateWorkDone', () => {
  it('refuses anything that is not an object', () => {
    for (const value of [null, [], 'x', 3, undefined]) expect(messages(value)).toEqual(['(file): must be a JSON object']);
  });

  it('names what is missing from an empty object', () => {
    expect(messages({})).toEqual([
      'asOf: must be a real date written as YYYY-MM-DD',
      'intro: list at least one paragraph',
      'legend: write some text here',
      'blocks: must be a list of 5 blocks',
      'includes: must be an object with a heading and paragraphs',
    ]);
  });

  it('wants a real date', () => {
    const data = copyOfFile();
    data.asOf = '2026-02-30';
    expect(messages(data)).toContain('asOf: must be a real date written as YYYY-MM-DD');
  });

  it('wants the note to end with the same date as asOf', () => {
    const data = copyOfFile();
    data.asOf = '2026-12-11';
    expect(messages(data)).toEqual(['includes.paragraphs: the last paragraph must be "Figures as of 11 December 2026."']);
  });

  it('wants the blocks in the fixed order', () => {
    const data = copyOfFile();
    data.blocks.reverse();
    expect(messages(data)).toContain('blocks[0].id: must be "six-player-tree"');
  });

  it('checks that a times and equals chain adds up', () => {
    const data = copyOfFile();
    data.blocks[0].figures[2].value = '1,508,000';
    expect(messages(data)).toEqual(['blocks[0].figures[2].value: 1,508,000 is not 1,508,663']);
  });

  it('refuses a figure with a bad kind or operator', () => {
    const data = copyOfFile();
    data.blocks[0].figures[0].kind = 'estimated';
    data.blocks[0].figures[3].operator = 'plus';
    expect(messages(data)).toEqual([
      'blocks[0].figures[0].kind: must be "measured" or "calculated"',
      'blocks[0].figures[3].operator: must be "times" or "equals" when given',
    ]);
  });

  it('wants a full text for an abbreviated value', () => {
    const data = copyOfFile();
    delete data.blocks[3].figures[3].spoken;
    expect(messages(data)).toEqual(['blocks[3].figures[3].spoken: an abbreviated value needs a full text for screen readers']);
  });

  it('refuses a value with no digit', () => {
    const data = copyOfFile();
    data.blocks[1].figures[0].value = 'Many';
    expect(messages(data)).toContain('blocks[1].figures[0].value: a value needs a digit');
  });

  it('refuses dashes, contrasts, sales words and named hands', () => {
    const data = copyOfFile();
    data.intro[0] = 'It is not just a tree -- it is huge, like A7o.';
    const found = messages(data).join('\n');
    for (const part of ['a double hyphen', 'a "not just" or "not only" contrast', 'uses "huge"', 'names a specific hand']) {
      expect(found).toContain(part);
    }
  });
});

describe('helpers', () => {
  it('writes the date out in words', () => {
    expect(formatAsOf('2026-12-10')).toBe('10 December 2026');
    expect(formatAsOf('2026-13-01')).toBeNull();
    expect(formatAsOf('10 December 2026')).toBeNull();
  });

  it('reads plain numbers only', () => {
    expect(plainNumber('1,508,663')).toBe(1508663);
    expect(plainNumber('169')).toBe(169);
    expect(plainNumber('157+')).toBeNull();
    expect(plainNumber('10,000 to 20,000')).toBeNull();
  });
});
