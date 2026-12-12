import type { GameType, StackDepthBb, TableFormat } from '@schema/preflop.types';
import { STORAGE_PREFIX } from './brand';
import type { ModeRoute } from '../shell/routes';

export const KEYS = {
  gameType: `${STORAGE_PREFIX}.gameType.v1`,
  format: `${STORAGE_PREFIX}.format.v1`,
  mttStackBb: `${STORAGE_PREFIX}.mttStackBb.v1`,
  simplifiedView: `${STORAGE_PREFIX}.simplifiedView.v1`,
  hasSelectedFormat: `${STORAGE_PREFIX}.hasSelectedFormat.v1`,
  lastMode: `${STORAGE_PREFIX}.lastMode.v1`,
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

export function loadSavedGameType(): GameType {
  return safeGet(KEYS.gameType) === 'mtt' ? 'mtt' : 'cash';
}

export function saveGameType(gameType: GameType): void {
  safeSet(KEYS.gameType, gameType);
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

export function loadSavedMttStack(): StackDepthBb {
  const raw = safeGet(KEYS.mttStackBb);
  if (raw === '20') return 20;
  return 40;
}

export function saveMttStack(stackBb: StackDepthBb): void {
  safeSet(KEYS.mttStackBb, String(stackBb));
}

export function hasSelectedFormatBefore(): boolean {
  return safeGet(KEYS.hasSelectedFormat) === 'true' && loadSavedFormat() !== null;
}

export function loadSimplifiedView(): boolean {
  return safeGet(KEYS.simplifiedView) !== 'false';
}

export function saveSimplifiedView(enabled: boolean): void {
  safeSet(KEYS.simplifiedView, enabled ? 'true' : 'false');
}

const MODE_VALUES: readonly ModeRoute[] = ['/learn', '/practice', '/explore'];
/** The stored value for Practice keeps its old spelling, so values already saved still read. */
const STORED_PRACTICE = '/practise';

/** The mode (Learn, Practice or Explore) the user was last in, or null on a first visit. */
export function loadLastMode(): ModeRoute | null {
  const raw = safeGet(KEYS.lastMode);
  if (raw === STORED_PRACTICE) return '/practice';
  return MODE_VALUES.find((mode) => mode === raw) ?? null;
}

export function saveLastMode(mode: ModeRoute): void {
  safeSet(KEYS.lastMode, mode === '/practice' ? STORED_PRACTICE : mode);
}
