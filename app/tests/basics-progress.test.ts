import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/basics', () => {
  const LADDER = ['seats', 'chart'];
  return { ladderIds: () => LADDER, isLessonId: (id: string) => LADDER.includes(id) };
});

import {
  BASICS_STORAGE_KEY,
  BASICS_VERSION,
  clearReturnTicket,
  emptyBasicsProgress,
  isLessonPassed,
  loadBasicsProgress,
  loadReturnTicket,
  MAX_LABEL_LENGTH,
  parseBasicsProgress,
  parseReturnTicket,
  resetBasicsProgress,
  RETURN_STORAGE_KEY,
  saveBasicsProgress,
  saveReturnTicket,
  withLessonOpened,
  withLessonPassed,
  withOfferDismissed,
  updateBasicsProgress,
  type BasicsProgress,
} from '../src/lib/basics-progress';

const KNOWN = ['seats', 'chart'];
const AT = '2026-12-09T10:00:00.000Z';
const LATER = '2026-12-10T08:30:15.123Z';

const good: BasicsProgress = {
  version: BASICS_VERSION,
  passed: { seats: AT },
  offer: { dismissed: 1, lastDismissedAt: LATER },
  opened: true,
};

const CLEAN = emptyBasicsProgress();

function parse(value: unknown): BasicsProgress {
  return parseBasicsProgress(JSON.stringify(value));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseBasicsProgress: text that is not a record', () => {
  const notRecords: (string | null)[] = [
    null,
    '',
    ' ',
    'null',
    'undefined',
    'NaN',
    'true',
    '0',
    '123',
    '"seats"',
    '[]',
    '[1,2,3]',
    '[{"version":1}]',
    'not json at all',
    '{',
    '{"version":1',
    '{"version":1}}',
    "{'version':1}",
    '\u0000',
    '﻿{"version":1}',
    '<script>alert(1)</script>',
    '{"version":1,"passed":',
    '😀',
    'x'.repeat(100),
  ];

  it('gives a clean record and does not throw', () => {
    for (const raw of notRecords) {
      expect(() => parseBasicsProgress(raw), String(raw)).not.toThrow();
      expect(parseBasicsProgress(raw), String(raw)).toEqual(CLEAN);
    }
  });

  it('refuses values that are not text', () => {
    for (const raw of [undefined, 7, {}, [], true, Symbol('x')]) {
      expect(parseBasicsProgress(raw as unknown as string)).toEqual(CLEAN);
    }
  });

  it('gives a clean record for an object with nothing in it', () => {
    expect(parseBasicsProgress('{}')).toEqual(CLEAN);
    expect(parse({ version: BASICS_VERSION })).toEqual(CLEAN);
  });

  it('reads a good record back exactly', () => {
    expect(parse(good)).toEqual(good);
  });
});

describe('parseBasicsProgress: versions', () => {
  it('discards every version but the current one', () => {
    for (const version of [0, 2, 3, -1, 1.5, 1.0000001, '1', [1], { v: 1 }, true, null, 'one', 10 ** 21]) {
      expect(parse({ ...good, version }), JSON.stringify(version)).toEqual(CLEAN);
    }
    const noVersion: Record<string, unknown> = { ...good };
    delete noVersion.version;
    expect(parse(noVersion)).toEqual(CLEAN);
  });

  it('reads 1.0 as version 1', () => {
    expect(parseBasicsProgress(JSON.stringify(good).replace('"version":1', '"version":1.0'))).toEqual(good);
  });

  it('discards a record written in an older shape without crashing', () => {
    expect(parse({ version: 0, lessons: ['seats'], done: true })).toEqual(CLEAN);
  });
});

describe('parseBasicsProgress: size', () => {
  it('does not parse text over the limit, however it is built', () => {
    expect(parseBasicsProgress(JSON.stringify({ ...good, note: 'x'.repeat(9_000) }))).toEqual(CLEAN);
    expect(parseBasicsProgress('x'.repeat(50_000_000))).toEqual(CLEAN);
    expect(parseBasicsProgress(`[${'0,'.repeat(10_000)}0]`)).toEqual(CLEAN);
  });

  it('reads a record that is just under the limit', () => {
    const padding = 'x'.repeat(8_192 - JSON.stringify({ ...good, note: '' }).length);
    const raw = JSON.stringify({ ...good, note: padding });
    expect(raw.length).toBe(8_192);
    expect(parseBasicsProgress(raw)).toEqual(good);
  });

  it('survives very deep nesting inside the limit', () => {
    const deep = `{"version":1,"passed":${'['.repeat(1_500)}${']'.repeat(1_500)},"offer":${'{"a":'.repeat(500)}1${'}'.repeat(500)}}`;
    expect(deep.length).toBeLessThan(8_192);
    expect(() => parseBasicsProgress(deep)).not.toThrow();
    expect(parseBasicsProgress(deep)).toEqual(CLEAN);
  });

  it('survives huge numbers and long keys', () => {
    const raw = `{"version":1,"offer":{"dismissed":1e999,"${'k'.repeat(7_000)}":1}}`;
    expect(parseBasicsProgress(raw)).toEqual(CLEAN);
  });
});

describe('parseBasicsProgress: passed lessons', () => {
  it('needs an object', () => {
    for (const passed of [null, [], ['seats'], 'seats', 7, true, [AT], undefined]) {
      expect(parse({ ...good, passed }).passed, JSON.stringify(passed)).toEqual({});
    }
  });

  it('keeps a good entry beside a bad one', () => {
    expect(parse({ ...good, passed: { seats: AT, chart: 'yesterday' } }).passed).toEqual({ seats: AT });
    expect(parse({ ...good, passed: { seats: 5, chart: LATER } }).passed).toEqual({ chart: LATER });
  });

  it('drops a time that is not an exact ISO time', () => {
    const bad: unknown[] = [
      '',
      ' ',
      'yesterday',
      '2026-12-09',
      '2026-12-09T10:00:00Z',
      '2026-12-09T10:00:00.000+00:00',
      '2026-12-09T10:00:00.000z',
      ' 2026-12-09T10:00:00.000Z',
      '2026-12-09T10:00:00.000Z ',
      '2026-12-09T10:00:00.000Z; DROP TABLE',
      '2026-13-09T10:00:00.000Z',
      '2026-12-32T10:00:00.000Z',
      '2026-02-30T10:00:00.000Z',
      '2026-12-09T25:00:00.000Z',
      '12/09/2026',
      'Wed Dec 09 2026 10:00:00 GMT+0000',
      AT.repeat(5),
      'x'.repeat(10_000),
      0,
      1_797_000_000_000,
      -1,
      null,
      true,
      false,
      {},
      [],
      [AT],
      { at: AT },
    ];
    for (const value of bad) {
      expect(parse({ ...good, passed: { seats: value } }).passed, JSON.stringify(value)?.slice(0, 40)).toEqual({});
    }
  });

  it("keeps a pass for a lesson not in this build's ladder", () => {
    const passed = { seats: AT, ghost: AT, 'made-hands': AT };
    expect(parse({ ...good, passed }).passed).toEqual(passed);
  });

  it('drops ids that are not well formed', () => {
    const passed = { seats: AT, Seats: AT, 'a b': AT, [`x${'y'.repeat(50)}`]: AT, '': AT };
    expect(parse({ ...good, passed }).passed).toEqual({ seats: AT });
  });

  it('keeps at most 64 passes', () => {
    const passed = Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`lesson-${i}`, AT]));
    expect(Object.keys(parse({ ...good, passed }).passed)).toHaveLength(64);
  });

  it('does not read an inherited property as a pass', () => {
    const raw = JSON.stringify({ ...good, passed: {} });
    expect(parseBasicsProgress(raw).passed).toEqual({});
  });
});

describe('parseBasicsProgress: the offer', () => {
  it('falls back for a part that is not an object', () => {
    for (const offer of [null, [], 'x', 3, true, [1, 2], undefined]) {
      expect(parse({ ...good, offer }).offer, JSON.stringify(offer)).toEqual(CLEAN.offer);
    }
  });

  it('accepts only whole numbers from 0 to 1000 for dismissed', () => {
    for (const dismissed of [0, 1, 2, 3, 999, 1000]) {
      expect(parse({ ...good, offer: { ...good.offer, dismissed } }).offer.dismissed).toBe(dismissed);
    }
    const bad = [-1, 0.5, 1.5, '2', '', null, true, [], {}, [2], undefined];
    for (const dismissed of bad) {
      expect(parse({ ...good, offer: { ...good.offer, dismissed } }).offer.dismissed, JSON.stringify(dismissed)).toBe(0);
    }
  });

  it('caps a large count instead of resetting it, so a turned-off offer stays off', () => {
    for (const dismissed of [1001, 1e9, Number.MAX_SAFE_INTEGER]) {
      expect(parse({ ...good, offer: { ...good.offer, dismissed } }).offer.dismissed).toBe(1000);
    }
  });

  it('reads Infinity as bad, not as a count', () => {
    const raw = '{"version":1,"offer":{"dismissed":1e999,"lastDismissedAt":null}}';
    expect(parseBasicsProgress(raw).offer.dismissed).toBe(0);
  });

  it('accepts an exact ISO time or null for lastDismissedAt', () => {
    expect(parse(good).offer.lastDismissedAt).toBe(LATER);
    for (const lastDismissedAt of ['soon', '2026-12-09', 0, {}, [], true, '', undefined]) {
      const offer = parse({ ...good, offer: { ...good.offer, lastDismissedAt } }).offer;
      expect(offer.lastDismissedAt, JSON.stringify(lastDismissedAt)).toBeNull();
      expect(offer.dismissed).toBe(1);
    }
  });

  it('drops a stored shownInSession: that flag belongs to the drill session', () => {
    const offer = parse({ ...good, offer: { ...good.offer, shownInSession: true } }).offer;
    expect('shownInSession' in offer).toBe(false);
  });

  it('ignores unknown fields inside the offer', () => {
    const offer = parse({ ...good, offer: { ...good.offer, admin: true, never: 'again' } }).offer;
    expect(Object.keys(offer).sort()).toEqual(['dismissed', 'lastDismissedAt']);
  });
});

describe('parseBasicsProgress: opened', () => {
  it('accepts only true', () => {
    for (const opened of ['true', 1, 'yes', [], {}, null, 0, undefined, false]) {
      expect(parse({ ...good, opened }).opened, JSON.stringify(opened)).toBe(false);
    }
    expect(parse({ ...good, opened: true }).opened).toBe(true);
  });
});

describe('parseBasicsProgress: hostile keys', () => {
  const protoCases: string[] = [
    '{"__proto__":{"polluted":true},"version":1}',
    '{"version":1,"__proto__":{"polluted":true}}',
    '{"version":1,"passed":{"__proto__":{"polluted":true},"seats":"2026-12-09T10:00:00.000Z"}}',
    '{"version":1,"passed":{"__proto__":"2026-12-09T10:00:00.000Z"}}',
    '{"version":1,"offer":{"__proto__":{"polluted":true},"dismissed":2}}',
    '{"version":1,"constructor":{"prototype":{"polluted":true}}}',
    '{"version":1,"passed":{"constructor":{"prototype":{"polluted":true}}}}',
    '{"version":1,"prototype":{"polluted":true},"toString":"x","hasOwnProperty":"x"}',
    '{"version":1,"passed":{"toString":"2026-12-09T10:00:00.000Z","hasOwnProperty":"x","valueOf":1}}',
  ];

  it('never pollutes Object.prototype', () => {
    for (const raw of protoCases) {
      parseBasicsProgress(raw);
      expect(({} as Record<string, unknown>).polluted, raw).toBeUndefined();
      expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
    }
  });

  it('returns plain objects with their own prototype and only the expected keys', () => {
    for (const raw of protoCases) {
      const result = parseBasicsProgress(raw);
      expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
      expect(Object.getPrototypeOf(result.passed)).toBe(Object.prototype);
      expect(Object.getPrototypeOf(result.offer)).toBe(Object.prototype);
      expect(Object.keys(result).sort()).toEqual(['offer', 'opened', 'passed', 'version']);
      expect(Object.keys(result.passed).every((key) => ['seats', 'constructor'].includes(key))).toBe(true);
    }
  });

  it('keeps the good parts next to a poisoned key', () => {
    const result = parseBasicsProgress(
      '{"version":1,"__proto__":{"x":1},"passed":{"__proto__":{"y":1},"seats":"2026-12-09T10:00:00.000Z"},"opened":true}',
    );
    expect(result.passed).toEqual({ seats: AT });
    expect(result.opened).toBe(true);
  });

  it('does not accept an id that is not a plain lesson id, even if the caller lists it', () => {
    const raw = '{"version":1,"passed":{"__proto__":"2026-12-09T10:00:00.000Z"}}';
    expect(parseBasicsProgress(raw).passed).toEqual({});
  });

  it('keeps a lesson called "constructor" as plain data that changes nothing else', () => {
    const raw = '{"version":1,"passed":{"constructor":"2026-12-09T10:00:00.000Z"}}';
    const { passed } = parseBasicsProgress(raw);
    expect(passed).toEqual({ constructor: AT });
    expect(Object.getPrototypeOf(passed)).toBe(Object.prototype);
    expect(Object.hasOwn(Object.prototype, 'polluted')).toBe(false);
  });

  it('does not copy unknown top-level fields', () => {
    const result = parse({ ...good, isAdmin: true, extra: { deep: 1 } });
    expect(result).toEqual(good);
    expect('isAdmin' in result).toBe(false);
  });

  it('does not share objects between two reads', () => {
    const first = parseBasicsProgress(JSON.stringify(good));
    const second = parseBasicsProgress(JSON.stringify(good));
    first.passed.chart = AT;
    expect(second.passed).toEqual({ seats: AT });
    expect(emptyBasicsProgress().passed).toEqual({});
  });
});

describe('parseBasicsProgress: always lands on something it can read again', () => {
  const samples: string[] = [
    'null',
    '[]',
    '{}',
    'x',
    '{"version":1}',
    JSON.stringify(good),
    '{"version":1,"passed":{"seats":7},"offer":{"dismissed":"2"},"opened":"yes"}',
    '{"version":1,"passed":{"seats":"2026-12-09T10:00:00.000Z"},"offer":[],"opened":true}',
    '{"version":1,"passed":{"seats":"2026-12-09T10:00:00.000Z"},"offer":{"dismissed":5}}',
  ];

  it('gives the same record when its own output is read again', () => {
    for (const raw of samples) {
      const once = parseBasicsProgress(raw);
      expect(parseBasicsProgress(JSON.stringify(once)), raw).toEqual(once);
    }
  });

  it('survives random junk', () => {
    let seed = 12345;
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed;
    };
    const pieces = ['{', '}', '[', ']', '"', ':', ',', '1', 'null', 'true', '"version"', '"passed"', '"offer"', '__proto__', 'e999', '-', '\\', '\u0000'];
    for (let i = 0; i < 500; i += 1) {
      const raw = Array.from({ length: 1 + (next() % 30) }, () => pieces[next() % pieces.length]).join('');
      expect(() => parseBasicsProgress(raw), raw).not.toThrow();
      expect(parseBasicsProgress(raw).version).toBe(BASICS_VERSION);
    }
  });
});

describe('updating progress', () => {
  it('marks a lesson passed and keeps the first time', () => {
    const once = withLessonPassed(emptyBasicsProgress(), 'seats', AT, KNOWN);
    expect(once.passed).toEqual({ seats: AT });
    expect(isLessonPassed(once, 'seats')).toBe(true);
    expect(isLessonPassed(once, 'chart')).toBe(false);
    expect(withLessonPassed(once, 'seats', LATER, KNOWN)).toBe(once);
  });

  it('ignores a lesson that is not in the ladder', () => {
    const start = emptyBasicsProgress();
    for (const id of ['ghost', '__proto__', 'constructor', '', 'Seats']) {
      expect(withLessonPassed(start, id, AT, KNOWN), id).toBe(start);
    }
  });

  it('does not read an inherited property as a pass', () => {
    expect(isLessonPassed(emptyBasicsProgress(), 'constructor')).toBe(false);
    expect(isLessonPassed(emptyBasicsProgress(), 'toString')).toBe(false);
  });

  it('uses the real ladder by default', () => {
    expect(withLessonPassed(emptyBasicsProgress(), 'chart').passed.chart).toBeTypeOf('string');
    expect(withLessonPassed(emptyBasicsProgress(), 'ghost').passed).toEqual({});
  });

  it('never saves a time it could not read back', () => {
    for (const at of ['', 'soon', '2026-12-09', 'x'.repeat(500)]) {
      const saved = withLessonPassed(emptyBasicsProgress(), 'seats', at, KNOWN);
      expect(saved.passed.seats).not.toBe(at);
      expect(parse(saved).passed).toEqual(saved.passed);
      const dismissed = withOfferDismissed(emptyBasicsProgress(), at);
      expect(parse(dismissed).offer).toEqual(dismissed.offer);
    }
  });

  it('counts each "Not now" and stops at the limit', () => {
    let progress = withOfferDismissed(emptyBasicsProgress(), AT);
    expect(progress.offer).toEqual({ dismissed: 1, lastDismissedAt: AT });
    progress = withOfferDismissed(progress, LATER);
    expect(progress.offer.dismissed).toBe(2);
    expect(progress.offer.lastDismissedAt).toBe(LATER);
    const full = { ...progress, offer: { ...progress.offer, dismissed: 1000 } };
    expect(withOfferDismissed(full, AT).offer.dismissed).toBe(1000);
  });

  it('records that a lesson was opened', () => {
    const start = emptyBasicsProgress();
    expect(withLessonOpened(start).opened).toBe(true);
    const done = withLessonOpened(start);
    expect(withLessonOpened(done)).toBe(done);
  });

  it('does not change the record it is given', () => {
    const copy = structuredClone(good);
    withLessonPassed(good, 'chart', AT, KNOWN);
    withOfferDismissed(good, LATER);
    withLessonOpened(good);
    expect(good).toEqual(copy);
  });

  it('only produces records the parser accepts unchanged', () => {
    let progress = withLessonOpened(emptyBasicsProgress());
    progress = withLessonPassed(progress, 'seats', AT, KNOWN);
    progress = withLessonPassed(progress, 'chart', LATER, KNOWN);
    progress = withOfferDismissed(progress, LATER);
    expect(parse(progress)).toEqual(progress);
  });
});

describe('the return ticket', () => {
  const ticket = { lessonId: 'seats', route: '/practice', label: 'your drill, hand 7 of 20', createdAt: AT };

  it('reads a good ticket back', () => {
    expect(parseReturnTicket(JSON.stringify(ticket))).toEqual(ticket);
  });

  it('reads a ticket saved with the old Practise address as Practice', () => {
    const old = { ...ticket, route: '/practise' };
    expect(parseReturnTicket(JSON.stringify(old))).toEqual(ticket);
  });

  it('gives null for text that is not a ticket, and does not throw', () => {
    const bad: (string | null)[] = [null, '', 'null', '[]', '{}', '"x"', '7', 'true', '{', 'garbage', '[1]', '\u0000', '{"route":'];
    for (const raw of bad) {
      expect(() => parseReturnTicket(raw), String(raw)).not.toThrow();
      expect(parseReturnTicket(raw), String(raw)).toBeNull();
    }
    for (const raw of [undefined, 3, {}, true]) expect(parseReturnTicket(raw as unknown as string)).toBeNull();
  });

  it('gives null when any field is missing or the wrong type', () => {
    for (const key of ['lessonId', 'route', 'label', 'createdAt']) {
      const rest: Record<string, unknown> = { ...ticket };
      delete rest[key];
      expect(parseReturnTicket(JSON.stringify(rest)), key).toBeNull();
      for (const value of [null, 7, true, [], {}, ['/practice']]) {
        expect(parseReturnTicket(JSON.stringify({ ...ticket, [key]: value })), `${key} ${JSON.stringify(value)}`).toBeNull();
      }
    }
  });

  it('accepts the screens a lesson can be opened from and refuses everything else', () => {
    for (const route of ['/', '/learn', '/practice', '/explore', '/about']) {
      expect(parseReturnTicket(JSON.stringify({ ...ticket, route }))?.route, route).toBe(route);
    }
    const bad = [
      '/basics',
      '/basics/seats',
      '/nope',
      '',
      'practice',
      '#/practice',
      '//evil.example',
      'https://evil.example',
      'javascript:alert(1)',
      '/practice/',
      '/Practice',
      '__proto__',
      'constructor',
      '/learn?x=1',
      '/practice ',
      '../x',
    ];
    for (const route of bad) {
      expect(parseReturnTicket(JSON.stringify({ ...ticket, route })), route).toBeNull();
    }
  });

  it('accepts a label of 1 to 80 plain characters', () => {
    expect(MAX_LABEL_LENGTH).toBe(80);
    for (const label of ['a', 'the charts', 'your drill, hand 7 of 20', 'x'.repeat(80), 'café → 😀']) {
      expect(parseReturnTicket(JSON.stringify({ ...ticket, label }))?.label, label).toBe(label);
    }
  });

  it('refuses a label that is empty, long, padded, or holds control or hidden characters', () => {
    const bad = [
      '',
      ' ',
      ' x',
      'x ',
      'x'.repeat(81),
      'x'.repeat(5_000),
      'a\nb',
      'a\tb',
      'a\rb',
      'a\u0000b',
      'a\u001bb',
      'a\u007fb',
      'a\u0085b',
      'a​b',
      'a‮b',
      'a⁦b',
      '﻿a',
    ];
    for (const label of bad) {
      expect(parseReturnTicket(JSON.stringify({ ...ticket, label })), JSON.stringify(label).slice(0, 30)).toBeNull();
    }
  });

  it('refuses a bad time', () => {
    for (const createdAt of ['', 'now', '2026-12-09', '2026-12-09T10:00:00Z', 0, null]) {
      expect(parseReturnTicket(JSON.stringify({ ...ticket, createdAt })), JSON.stringify(createdAt)).toBeNull();
    }
  });

  it('refuses text over the limit', () => {
    expect(parseReturnTicket(JSON.stringify({ ...ticket, note: 'x'.repeat(2_000) }))).toBeNull();
    expect(parseReturnTicket('x'.repeat(10_000_000))).toBeNull();
  });

  it('rebuilds the ticket and drops other fields and poisoned keys', () => {
    const raw = JSON.stringify({ ...ticket, extra: 1 }).replace('{', '{"__proto__":{"polluted":true},');
    const result = parseReturnTicket(raw);
    expect(result).toEqual(ticket);
    expect(Object.keys(result ?? {}).sort()).toEqual(['createdAt', 'label', 'lessonId', 'route']);
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('gives null for an array or a quoted string holding a ticket', () => {
    expect(parseReturnTicket(JSON.stringify([ticket]))).toBeNull();
    expect(parseReturnTicket(JSON.stringify(JSON.stringify(ticket)))).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Storage access
// ---------------------------------------------------------------------------

class FakeStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

/** Puts a fake `window` in place. A value that is an Error is thrown when the page reads that storage. */
function stubStorage(local: unknown, session: unknown): void {
  vi.stubGlobal('window', {
    get localStorage() {
      if (local instanceof Error) throw local;
      return local;
    },
    get sessionStorage() {
      if (session instanceof Error) throw session;
      return session;
    },
  });
}

describe('storage keys and places', () => {
  it('uses the keys in the plan', () => {
    expect(BASICS_STORAGE_KEY).toBe('opengto.basics.v1');
    expect(RETURN_STORAGE_KEY).toBe('opengto.return.v1');
  });

  it('keeps progress in localStorage and the ticket in sessionStorage', () => {
    const local = new FakeStorage();
    const session = new FakeStorage();
    stubStorage(local, session);
    expect(saveBasicsProgress(good)).toBe(true);
    expect(saveReturnTicket('seats', '/practice', 'your drill, hand 7 of 20', AT)).toBe(true);
    expect([...local.data.keys()]).toEqual([BASICS_STORAGE_KEY]);
    expect([...session.data.keys()]).toEqual([RETURN_STORAGE_KEY]);
    expect(loadBasicsProgress()).toEqual(good);
    expect(loadReturnTicket('seats')).toEqual({ lessonId: 'seats', route: '/practice', label: 'your drill, hand 7 of 20', createdAt: AT });
  });

  it('replaces an earlier ticket and clears it', () => {
    const session = new FakeStorage();
    stubStorage(new FakeStorage(), session);
    saveReturnTicket('seats', '/learn', 'the charts', AT);
    saveReturnTicket('seats', '/practice', 'your drill', LATER);
    expect(loadReturnTicket('seats')?.route).toBe('/practice');
    clearReturnTicket();
    expect(loadReturnTicket('seats')).toBeNull();
    expect(session.data.size).toBe(0);
  });

  it('gives a ticket only to the lesson it was made for', () => {
    stubStorage(new FakeStorage(), new FakeStorage());
    saveReturnTicket('seats', '/practice', 'your drill', AT);
    expect(loadReturnTicket('chart')).toBeNull();
    expect(loadReturnTicket('seats')?.label).toBe('your drill');
    expect(saveReturnTicket('Bad Id', '/learn', 'x', AT)).toBe(false);
  });

  it('refuses labels with invisible characters', () => {
    stubStorage(new FakeStorage(), new FakeStorage());
    for (const mark of [' ', ' ', '؜', '⁠', '­', '᠎', '​', '‮']) {
      expect(saveReturnTicket('seats', '/learn', `the${mark}charts`, AT), mark).toBe(false);
    }
  });

  it('keeps a pass when another tab saved it after this one loaded', () => {
    stubStorage(new FakeStorage(), new FakeStorage());
    const held = loadBasicsProgress();
    updateBasicsProgress((p) => withLessonPassed(p, 'seats', AT, KNOWN));
    const next = updateBasicsProgress(withOfferDismissed);
    expect(held.passed).toEqual({});
    expect(next.passed).toEqual({ seats: AT });
    expect(loadBasicsProgress().passed).toEqual({ seats: AT });
    expect(loadBasicsProgress().offer.dismissed).toBe(1);
  });

  it('returns the new record from an update even when saving fails', () => {
    stubStorage(new Error('blocked'), new Error('blocked'));
    expect(updateBasicsProgress(withLessonOpened).opened).toBe(true);
  });

  it('resets progress', () => {
    const local = new FakeStorage();
    stubStorage(local, new FakeStorage());
    saveBasicsProgress(good);
    expect(resetBasicsProgress()).toEqual(CLEAN);
    expect(local.data.size).toBe(0);
    expect(loadBasicsProgress()).toEqual(CLEAN);
  });

  it('does not save a ticket with a bad route, label or time', () => {
    const session = new FakeStorage();
    stubStorage(new FakeStorage(), session);
    expect(saveReturnTicket('seats', '/basics', 'the lessons', AT)).toBe(false);
    expect(saveReturnTicket('seats', '/learn', '', AT)).toBe(false);
    expect(saveReturnTicket('seats', '/learn', 'x'.repeat(81), AT)).toBe(false);
    expect(saveReturnTicket('seats', '/learn', 'line\nbreak', AT)).toBe(false);
    expect(saveReturnTicket('seats', '/nope' as never, 'x', AT)).toBe(false);
    expect(saveReturnTicket('seats', '/learn', 'x', 'later')).toBe(false);
    expect(session.data.size).toBe(0);
  });

  it('loads a clean record or no ticket when storage holds hostile text', () => {
    const local = new FakeStorage();
    const session = new FakeStorage();
    stubStorage(local, session);
    for (const text of ['{', 'null', '[]', '{"version":1,"__proto__":{"polluted":true}}', 'x'.repeat(100_000)]) {
      local.setItem(BASICS_STORAGE_KEY, text);
      session.setItem(RETURN_STORAGE_KEY, text);
      expect(loadBasicsProgress(), text.slice(0, 20)).toEqual(CLEAN);
      expect(loadReturnTicket('seats'), text.slice(0, 20)).toBeNull();
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('writes a record that reads back unchanged after every update', () => {
    stubStorage(new FakeStorage(), new FakeStorage());
    let progress = withLessonPassed(withLessonOpened(emptyBasicsProgress()), 'seats');
    progress = withOfferDismissed(progress);
    expect(saveBasicsProgress(progress)).toBe(true);
    expect(loadBasicsProgress()).toEqual(progress);
  });
});

describe('a browser that blocks or breaks storage', () => {
  const blocked = () => new DOMException('The operation is insecure.', 'SecurityError');

  const failingStorage = (...failing: ('getItem' | 'setItem' | 'removeItem')[]) => {
    const storage = new FakeStorage();
    for (const method of failing) {
      storage[method] = () => {
        throw new Error('storage broke');
      };
    }
    return storage;
  };

  function useEverything(): void {
    expect(loadBasicsProgress()).toEqual(CLEAN);
    expect(loadReturnTicket('seats')).toBeNull();
    expect(saveBasicsProgress(good)).toBe(false);
    expect(saveReturnTicket('seats', '/learn', 'the charts', AT)).toBe(false);
    expect(resetBasicsProgress()).toEqual(CLEAN);
    expect(() => clearReturnTicket()).not.toThrow();
  }

  it('works when there is no window at all', () => {
    useEverything();
  });

  it('works when reading the storage object throws', () => {
    stubStorage(blocked(), blocked());
    useEverything();
  });

  it('works when storage is null or not an object', () => {
    stubStorage(null, undefined);
    useEverything();
    stubStorage(5, 'storage');
    useEverything();
  });

  it('works when every call throws', () => {
    stubStorage(failingStorage('getItem', 'setItem', 'removeItem'), failingStorage('getItem', 'setItem', 'removeItem'));
    useEverything();
  });

  it('reports a full storage as not saved and keeps loading', () => {
    stubStorage(failingStorage('setItem'), failingStorage('setItem'));
    expect(saveBasicsProgress(good)).toBe(false);
    expect(saveReturnTicket('seats', '/learn', 'the charts', AT)).toBe(false);
    expect(loadBasicsProgress()).toEqual(CLEAN);
  });

  it('treats a stored value that is not text as nothing stored', () => {
    for (const value of [5, {}, [], true, undefined, null, () => 'x']) {
      const storage = new FakeStorage();
      storage.getItem = () => value as never;
      stubStorage(storage, storage);
      expect(loadBasicsProgress()).toEqual(CLEAN);
      expect(loadReturnTicket('seats')).toBeNull();
    }
  });

  it('still lets the page keep progress in memory', () => {
    stubStorage(blocked(), blocked());
    const progress = withLessonPassed(withLessonOpened(emptyBasicsProgress()), 'seats');
    expect(saveBasicsProgress(progress)).toBe(false);
    expect(isLessonPassed(progress, 'seats')).toBe(true);
  });
});
