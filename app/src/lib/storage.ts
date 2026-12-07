import type { TableFormat } from '@schema/preflop.types';

const KEYS = {
  format: 'opengto.format.v1',
  simplifiedView: 'opengto.simplifiedView.v1',
  hasSelectedFormat: 'opengto.hasSelectedFormat.v1',
} as const;

function safeGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private browsing write failures.
  }
}

export function loadSavedFormat(): TableFormat | null {
  const raw = safeGet(KEYS.format);
  if (raw === '6max' || raw === '9max') return raw;
  return null;
}

export function saveFormat(format: TableFormat): void {
  safeSet(KEYS.format, format);
  safeSet(KEYS.hasSelectedFormat, 'true');
}

export function hasSelectedFormatBefore(): boolean {
  return safeGet(KEYS.hasSelectedFormat) === 'true' && loadSavedFormat() !== null;
}

export function loadSimplifiedView(): boolean {
  const raw = safeGet(KEYS.simplifiedView);
  if (raw === 'false') return false;
  return true;
}

export function saveSimplifiedView(enabled: boolean): void {
  safeSet(KEYS.simplifiedView, enabled ? 'true' : 'false');
}
