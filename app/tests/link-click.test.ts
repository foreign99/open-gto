import { describe, expect, it } from 'vitest';
import { opensInThisTab } from '../src/shell/link-click';

const plain = { button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };

describe('opensInThisTab', () => {
  it('is true for a plain click with the main button', () => {
    expect(opensInThisTab(plain)).toBe(true);
  });

  it('is false for a click that opens a new tab or window, or saves the link', () => {
    expect(opensInThisTab({ ...plain, ctrlKey: true })).toBe(false);
    expect(opensInThisTab({ ...plain, metaKey: true })).toBe(false);
    expect(opensInThisTab({ ...plain, shiftKey: true })).toBe(false);
    expect(opensInThisTab({ ...plain, altKey: true })).toBe(false);
    expect(opensInThisTab({ ...plain, button: 1 })).toBe(false);
  });
});
