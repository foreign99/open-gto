import { describe, expect, it } from 'vitest';
import { validateWhatsNext, WHATS_NEXT_HEADINGS } from '../../schema/validate-whats-next';
import file from '../src/content/whats-next.json';

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

function copyOfFile(): Json {
  return JSON.parse(JSON.stringify(file)) as Json;
}

function messages(data: unknown): string[] {
  return validateWhatsNext(data).map((issue) => `${issue.path}: ${issue.message}`);
}

describe('the shipped What\'s next file', () => {
  it('passes the check', () => {
    expect(messages(file)).toEqual([]);
  });

  it('has the three groups in order, with 3, 4 and 3 items', () => {
    expect(file.groups.map((group) => group.heading)).toEqual([...WHATS_NEXT_HEADINGS]);
    expect(file.groups.map((group) => group.items.length)).toEqual([3, 4, 3]);
  });

  it('points the closing line at the word Feedback', () => {
    expect(file.closing.linkText).toBe('Feedback');
    expect(file.closing.text).toContain('through Feedback.');
  });
});

describe('validateWhatsNext', () => {
  it('refuses anything that is not an object', () => {
    for (const value of [null, [], 'x', 3, undefined]) expect(messages(value)).toEqual(['(file): must be a JSON object']);
  });

  it('names a missing intro, groups and closing', () => {
    expect(messages({})).toEqual([
      'intro: write some text here',
      'groups: must be a list of three groups',
      'closing: must be an object with text and linkText',
    ]);
  });

  it('wants the headings in the fixed order', () => {
    const data = copyOfFile();
    data.groups.reverse();
    expect(messages(data)).toContain('groups[0].heading: must be "Being worked on now"');
  });

  it('wants one or two sentences in an item', () => {
    const data = copyOfFile();
    data.groups[0].items[0].text = 'One. Two. Three.';
    data.groups[0].items[1].text = '';
    expect(messages(data)).toEqual([
      'groups[0].items[0].text: write one or two sentences, not 3',
      'groups[0].items[1].text: write some text here',
    ]);
  });

  it('refuses dashes, dates and promise words', () => {
    const data = copyOfFile();
    data.groups[1].items[0].text = 'Out in March 2027 -- stay tuned, coming soon.';
    const found = messages(data).join('\n');
    for (const part of ['a double hyphen', 'a year', 'a month', 'stay tuned', 'coming', 'soon']) expect(found).toContain(part);
  });

  it('does not mistake the product name for a banned word', () => {
    const data = copyOfFile();
    data.groups[0].items[0].text = 'GTO Libre is measured again.';
    expect(messages(data)).toEqual([]);
  });

  it('wants the link text to appear once in the closing line', () => {
    const data = copyOfFile();
    data.closing.linkText = 'Contact';
    expect(messages(data)).toEqual(['closing.linkText: must appear once in the closing text, found 0']);
  });

  it('refuses a title that ends with a full stop', () => {
    const data = copyOfFile();
    data.groups[2].items[0].title = 'Deeper stacks.';
    expect(messages(data)).toEqual(['groups[2].items[0].title: a title does not end with a full stop']);
  });
});
