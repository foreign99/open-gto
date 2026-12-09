import { describe, expect, it } from 'vitest';
import { currentShownFormat, reportShownFormat } from '../src/shell/shown-format';

describe('shown table size store', () => {
  it('is empty with no report', () => {
    expect(currentShownFormat()).toBeNull();
  });

  it('keeps the size while any one of two same-size reports is still up', () => {
    const first = reportShownFormat('9max');
    const second = reportShownFormat('9max');
    first();
    expect(currentShownFormat()).toBe('9max');
    second();
    expect(currentShownFormat()).toBeNull();
  });

  it('withdrawing the same report twice does not clear another report', () => {
    const first = reportShownFormat('6max');
    const second = reportShownFormat('6max');
    first();
    first();
    expect(currentShownFormat()).toBe('6max');
    second();
    expect(currentShownFormat()).toBeNull();
  });

  it('shows the latest size and falls back when it goes', () => {
    const six = reportShownFormat('6max');
    const nine = reportShownFormat('9max');
    expect(currentShownFormat()).toBe('9max');
    nine();
    expect(currentShownFormat()).toBe('6max');
    six();
    expect(currentShownFormat()).toBeNull();
  });
});
