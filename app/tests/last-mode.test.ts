import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadLastMode, saveLastMode } from '../src/lib/storage';

const KEY = 'opengto.lastMode.v1';

describe('the remembered mode', () => {
  let data: Map<string, string>;

  beforeEach(() => {
    data = new Map();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => void data.set(key, value),
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads a Practice mode stored under the old spelling', () => {
    data.set(KEY, '/practise');
    expect(loadLastMode()).toBe('/practice');
  });

  it('keeps storing Practice under the old value, so stored values do not change', () => {
    saveLastMode('/practice');
    expect(data.get(KEY)).toBe('/practise');
    expect(loadLastMode()).toBe('/practice');
  });

  it('stores the other modes as they are', () => {
    saveLastMode('/learn');
    expect(data.get(KEY)).toBe('/learn');
    expect(loadLastMode()).toBe('/learn');
  });

  it('gives null for anything else', () => {
    data.set(KEY, '/nope');
    expect(loadLastMode()).toBeNull();
  });
});
