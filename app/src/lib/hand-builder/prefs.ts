import type { AnteType } from '@schema/hand.types';
import { STORAGE_PREFIX } from '../brand';
import { readItem, writeItem } from '../safe-storage';
import type { EntrySetup } from './entry';
import type { TableSize } from './layout';

/** localStorage key for what the hand builder remembers from the last hand. */
export const HAND_PREFS_KEY = `${STORAGE_PREFIX}.handPrefs.v1`;

export interface HandPrefs {
  version: 1;
  tableSize: TableSize;
  stack: number;
  smallBlind: number;
  bigBlind: number;
  ante: { type: AnteType; amount: number };
  straddle: { amount: number } | null;
  stakesLabel: string;
  /** The size preset last used in each situation, such as "open" to "p2.5". */
  lastPresets: Record<string, string>;
}

export const DEFAULT_HAND_PREFS: HandPrefs = {
  version: 1,
  tableSize: 6,
  stack: 100,
  smallBlind: 0.5,
  bigBlind: 1,
  ante: { type: 'none', amount: 0 },
  straddle: null,
  stakesLabel: '',
  lastPresets: {},
};

const ANTES: readonly AnteType[] = ['none', 'every', 'bb'];
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const amount = (value: unknown, fallback: number, positive = true): number =>
  typeof value === 'number' && Number.isFinite(value) && value <= 1_000_000 && Number(value.toFixed(2)) === value && (positive ? value > 0 : value >= 0)
    ? value
    : fallback;

/** Reads stored text into prefs. Anything missing, malformed or out of range falls back per field. */
export function parseHandPrefs(text: string | null): HandPrefs {
  if (!text) return DEFAULT_HAND_PREFS;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return DEFAULT_HAND_PREFS;
  }
  if (!isRecord(value)) return DEFAULT_HAND_PREFS;
  const d = DEFAULT_HAND_PREFS;
  const smallBlind = amount(value.smallBlind, d.smallBlind);
  const bigBlind = amount(value.bigBlind, d.bigBlind);
  const ante = isRecord(value.ante) && ANTES.includes(value.ante.type as AnteType) ? (value.ante as HandPrefs['ante']) : d.ante;
  const straddle = isRecord(value.straddle) ? amount(value.straddle.amount, 0) : 0;
  const presets = isRecord(value.lastPresets) ? value.lastPresets : {};
  const lastPresets: Record<string, string> = {};
  for (const [key, preset] of Object.entries(presets).slice(0, 10)) {
    if (/^[a-z-]{1,12}$/.test(key) && typeof preset === 'string' && /^[a-z0-9.]{1,8}$/.test(preset)) lastPresets[key] = preset;
  }
  const valid = smallBlind <= bigBlind;
  return {
    version: 1,
    tableSize: value.tableSize === 9 ? 9 : 6,
    stack: amount(value.stack, d.stack),
    smallBlind: valid ? smallBlind : d.smallBlind,
    bigBlind: valid ? bigBlind : d.bigBlind,
    ante: ante.type === 'none' ? d.ante : { type: ante.type, amount: amount(ante.amount, 1) },
    straddle: straddle > 0 ? { amount: straddle } : null,
    stakesLabel: typeof value.stakesLabel === 'string' ? value.stakesLabel.slice(0, 40) : '',
    lastPresets,
  };
}

export function loadHandPrefs(): HandPrefs {
  return parseHandPrefs(readItem('local', HAND_PREFS_KEY));
}

export function saveHandPrefs(prefs: HandPrefs): void {
  writeItem('local', HAND_PREFS_KEY, JSON.stringify(prefs));
}

/** The setup form filled from the remembered choices. */
export function applyPrefs(setup: EntrySetup, prefs: HandPrefs): EntrySetup {
  const { stack, smallBlind, bigBlind, ante, straddle, stakesLabel, tableSize } = prefs;
  return { ...setup, tableSize, stack, smallBlind, bigBlind, ante, straddle, stakesLabel };
}

/** The choices to remember from a setup. */
export function prefsFrom(setup: EntrySetup, lastPresets: Record<string, string>): HandPrefs {
  const { stack, smallBlind, bigBlind, ante, straddle, stakesLabel, tableSize } = setup;
  return { version: 1, tableSize, stack, smallBlind, bigBlind, ante, straddle, stakesLabel, lastPresets };
}
