import { isLessonIdSyntax } from '@schema/lesson.types';
import { STORAGE_PREFIX } from './brand';
import { ladderIds } from './basics';
import { readItem, removeItem, writeItem } from './safe-storage';
import { ALL_ROUTES, type RoutePath } from '../shell/routes';

/**
 * Where the player is in "Start from the basics", and the ticket that takes them back to the
 * screen they came from. Everything read from storage is untrusted: it is parsed by known
 * field, rebuilt rather than copied, and anything wrong falls back to a clean value. Nothing
 * here throws.
 */

/** Bump when the stored shape changes incompatibly. Other versions are discarded, not migrated. */
export const BASICS_VERSION = 1;
export const BASICS_STORAGE_KEY = `${STORAGE_PREFIX}.basics.v1`;
export const RETURN_STORAGE_KEY = `${STORAGE_PREFIX}.return.v1`;

/** A real record is well under 1 KB; anything this long is corrupt and is not even parsed. */
const MAX_BASICS_TEXT = 8_192;
const MAX_TICKET_TEXT = 1_024;
const MAX_DISMISSED = 1_000;
const MAX_PASSED = 64;
const MAX_ISO_LENGTH = 64;
export const MAX_LABEL_LENGTH = 80;
/** Control characters, and the invisible marks that can reorder or hide the text beside them. */
const UNSAFE_CODE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x00, 0x1f],
  [0x7f, 0x9f],
  [0x00ad, 0x00ad],
  [0x061c, 0x061c],
  [0x180e, 0x180e],
  [0x200b, 0x200f],
  [0x2028, 0x202e],
  [0x2060, 0x2064],
  [0x2066, 0x2069],
  [0xfeff, 0xfeff],
];

export interface OfferState {
  /** How many times the player answered "Not now". */
  dismissed: number;
  /** ISO time of the last "Not now", or null. */
  lastDismissedAt: string | null;
}

export interface BasicsProgress {
  version: typeof BASICS_VERSION;
  /**
   * Lesson id to the ISO time it was passed. Passes for lessons that are not in this build's
   * ladder are kept, so pulling a lesson from a build does not erase them; anything that counts
   * or shows passes tests ids against the ladder.
   */
  passed: Record<string, string>;
  offer: OfferState;
  /** True once the player has opened any lesson. */
  opened: boolean;
}

export function emptyBasicsProgress(): BasicsProgress {
  return {
    version: BASICS_VERSION,
    passed: {},
    offer: { dismissed: 0, lastDismissedAt: null },
    opened: false,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function field(source: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(source, key) ? source[key] : undefined;
}

/** A time written by `toISOString`. Anything that does not read back to itself is refused. */
function isIsoTime(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_ISO_LENGTH) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

/** `at` when it is a time the parser will read back, else now. Keeps every saved time loadable. */
function loadableTime(at: string): string {
  return isIsoTime(at) ? at : new Date().toISOString();
}

function readPassed(value: unknown): Record<string, string> {
  const passed: Record<string, string> = {};
  if (!isRecord(value)) return passed;
  for (const id of Object.keys(value)) {
    if (Object.keys(passed).length >= MAX_PASSED) break;
    const at = field(value, id);
    if (isLessonIdSyntax(id) && isIsoTime(at)) passed[id] = at;
  }
  return passed;
}

function readOffer(value: unknown): OfferState {
  const offer = emptyBasicsProgress().offer;
  if (!isRecord(value)) return offer;
  const dismissed = field(value, 'dismissed');
  const at = field(value, 'lastDismissedAt');
  return {
    dismissed:
      typeof dismissed === 'number' && Number.isInteger(dismissed) && dismissed >= 0
        ? Math.min(dismissed, MAX_DISMISSED)
        : 0,
    lastDismissedAt: isIsoTime(at) ? at : null,
  };
}

/**
 * Reads stored text. Returns a clean record for null, text that is too long, invalid JSON,
 * a value that is not an object, or another version. Otherwise each part is checked on its
 * own and rebuilt: lesson ids are read by own property and must be well formed (so
 * "__proto__" and "constructor" do nothing), at most 64 are kept, pass times must be exact ISO times, counts must
 * be whole numbers in range, flags must be true or false. Bad parts fall back, good parts
 * stay. Never throws.
 */
export function parseBasicsProgress(raw: string | null): BasicsProgress {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_BASICS_TEXT) return emptyBasicsProgress();
  try {
    const data: unknown = JSON.parse(raw);
    if (!isRecord(data) || field(data, 'version') !== BASICS_VERSION) return emptyBasicsProgress();
    return {
      version: BASICS_VERSION,
      passed: readPassed(field(data, 'passed')),
      offer: readOffer(field(data, 'offer')),
      opened: field(data, 'opened') === true,
    };
  } catch {
    return emptyBasicsProgress();
  }
}

export function loadBasicsProgress(): BasicsProgress {
  return parseBasicsProgress(readItem('local', BASICS_STORAGE_KEY));
}

/** Writes progress to this browser. Never throws; returns false when it could not save. */
export function saveBasicsProgress(progress: BasicsProgress): boolean {
  return writeItem('local', BASICS_STORAGE_KEY, JSON.stringify(progress));
}

/**
 * Loads the stored progress, applies `change` and saves the result. Every write goes through
 * here: a screen never saves a record it has been holding in state, because another tab may
 * have saved a pass since. Returns the new record even when saving fails, so the page keeps it
 * in memory.
 */
export function updateBasicsProgress(change: (current: BasicsProgress) => BasicsProgress): BasicsProgress {
  const next = change(loadBasicsProgress());
  saveBasicsProgress(next);
  return next;
}

/** Deletes the stored progress and returns a clean record. */
export function resetBasicsProgress(): BasicsProgress {
  removeItem('local', BASICS_STORAGE_KEY);
  return emptyBasicsProgress();
}

export function isLessonPassed(progress: BasicsProgress, lessonId: string): boolean {
  return Object.hasOwn(progress.passed, lessonId);
}

/** Marks a lesson passed. A lesson already passed keeps its first time; an unknown id changes nothing. */
export function withLessonPassed(
  progress: BasicsProgress,
  lessonId: string,
  at: string = new Date().toISOString(),
  knownIds: readonly string[] = ladderIds(),
): BasicsProgress {
  if (!knownIds.includes(lessonId) || isLessonPassed(progress, lessonId)) return progress;
  return { ...progress, passed: { ...progress.passed, [lessonId]: loadableTime(at) } };
}

export function withLessonOpened(progress: BasicsProgress): BasicsProgress {
  return progress.opened ? progress : { ...progress, opened: true };
}

/** Counts one "Not now" on the struggle offer. */
export function withOfferDismissed(progress: BasicsProgress, at: string = new Date().toISOString()): BasicsProgress {
  const dismissed = Math.min(progress.offer.dismissed + 1, MAX_DISMISSED);
  return { ...progress, offer: { ...progress.offer, dismissed, lastDismissedAt: loadableTime(at) } };
}

// ---------------------------------------------------------------------------
// Return ticket
// ---------------------------------------------------------------------------

/** Where a lesson was opened from. It lives in sessionStorage, so it dies with the tab. */
export interface ReturnTicket {
  /** The lesson this ticket was made for. Any other lesson ignores it. */
  lessonId: string;
  /** The screen to go back to. Never the lessons themselves. */
  route: RoutePath;
  /** What the back link says after "Back to", for example "your drill, hand 7 of 20". */
  label: string;
  createdAt: string;
}

const RETURN_ROUTES: readonly string[] = ALL_ROUTES.filter((route) => route !== '/basics');

function hasUnsafeCharacter(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (UNSAFE_CODE_RANGES.some(([low, high]) => code >= low && code <= high)) return true;
  }
  return false;
}

function isLabel(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim() === value &&
    value.length > 0 &&
    value.length <= MAX_LABEL_LENGTH &&
    !hasUnsafeCharacter(value)
  );
}

function readTicket(value: unknown): ReturnTicket | null {
  if (!isRecord(value)) return null;
  const lessonId = field(value, 'lessonId');
  // A ticket saved before the Practice spelling change names the old address.
  const stored = field(value, 'route');
  const route = stored === '/practise' ? '/practice' : stored;
  const label = field(value, 'label');
  const createdAt = field(value, 'createdAt');
  if (!isLessonIdSyntax(lessonId)) return null;
  if (typeof route !== 'string' || !RETURN_ROUTES.includes(route)) return null;
  if (!isLabel(label) || !isIsoTime(createdAt)) return null;
  return { lessonId, route: route as RoutePath, label, createdAt };
}

/** Reads stored ticket text. Null for anything that is not a whole, valid ticket. Never throws. */
export function parseReturnTicket(raw: string | null): ReturnTicket | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_TICKET_TEXT) return null;
  try {
    return readTicket(JSON.parse(raw));
  } catch {
    return null;
  }
}

/** The ticket for `lessonId`, or null when there is none or it was made for another lesson. */
export function loadReturnTicket(lessonId: string): ReturnTicket | null {
  const ticket = parseReturnTicket(readItem('session', RETURN_STORAGE_KEY));
  return ticket?.lessonId === lessonId ? ticket : null;
}

/**
 * Stores where the player came from, replacing any earlier ticket. Returns false, and stores
 * nothing, when the route or label is not allowed or storage is blocked.
 */
export function saveReturnTicket(
  lessonId: string,
  route: RoutePath,
  label: string,
  now: string = new Date().toISOString(),
): boolean {
  const ticket = readTicket({ lessonId, route, label, createdAt: now });
  return ticket !== null && writeItem('session', RETURN_STORAGE_KEY, JSON.stringify(ticket));
}

export function clearReturnTicket(): void {
  removeItem('session', RETURN_STORAGE_KEY);
}
