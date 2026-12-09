import type { PreflopDataset } from '@schema/preflop.types';
import { afterEach, describe, expect, it, vi } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import {
  answer,
  buildReviewSession,
  buildSession,
  chartsFor,
  drillChartsFromDataset,
  nextCard,
  type OpenAnswer,
  type Session,
} from '../src/lib/drill';
import {
  clearDrillPause,
  DRILL_PAUSE_KEY,
  loadDrillPause,
  parseDrillPause,
  pauseOf,
  rebuildSession,
  saveDrillPause,
  type DrillOrigin,
  type DrillPause,
} from '../src/lib/drill-pause';

const charts = drillChartsFromDataset(cash6Max as unknown as PreflopDataset);
const SETUP = { seat: 'all', openSizeBb: 2.5 } as const;
const SEED = 12345;

class FakeStorage {
  data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

function stubStorage(session: unknown): void {
  vi.stubGlobal('window', {
    get localStorage() {
      return new FakeStorage();
    },
    get sessionStorage() {
      if (session instanceof Error) throw session;
      return session;
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function normalSession(): Session {
  return buildSession(chartsFor(charts, SETUP.seat, SETUP.openSizeBb), SEED);
}

/** Answers `count` cards, always the less frequent action, so misses come back as second looks. */
function play(session: Session, count: number): Session {
  let current = session;
  for (let i = 0; i < count; i += 1) {
    const card = nextCard(current);
    if (!card) break;
    const choice: OpenAnswer = card.raisePct >= 50 ? 'fold' : 'raise';
    current = answer(current, card.id, choice);
  }
  return current;
}

const NORMAL_ORIGIN: DrillOrigin = { kind: 'normal', setup: SETUP, seed: SEED };

function goodRecord(): Record<string, unknown> {
  return {
    version: 1,
    kind: 'normal',
    setup: { seat: 'all', openSizeBb: 2.5 },
    seed: SEED,
    answers: [{ cardId: 'CO@2.5:AA', choice: 'raise' }],
    offerShown: true,
  };
}

function parse(change: Record<string, unknown>): DrillPause | null {
  return parseDrillPause(JSON.stringify({ ...goodRecord(), ...change }));
}

describe('parseDrillPause: a good record', () => {
  it('reads every field', () => {
    expect(parse({})).toEqual({
      kind: 'normal',
      setup: { seat: 'all', openSizeBb: 2.5 },
      seed: SEED,
      answers: [{ cardId: 'CO@2.5:AA', choice: 'raise' }],
      offerShown: true,
    });
  });

  it('reads a review session with its hands, dropping a bad one', () => {
    const targets = [
      { seat: 'CO', format: '6max', openSizeBb: 2.5, hand: 'AKs' },
      { seat: 'NOPE', format: '6max', openSizeBb: 2.5, hand: 'AKs' },
      { seat: 'BTN', openSizeBb: 3, hand: 'T9s', extra: 'x' },
    ];
    expect(parse({ kind: 'review', targets })?.targets).toEqual([
      { seat: 'CO', format: '6max', openSizeBb: 2.5, hand: 'AKs' },
      { seat: 'BTN', format: '6max', openSizeBb: 3, hand: 'T9s' },
    ]);
  });

  it('reads a nine-seat setup', () => {
    expect(parse({ setup: { seat: 'UTG+1', openSizeBb: 2, format: '9max' } })?.setup).toEqual({
      seat: 'UTG+1',
      openSizeBb: 2,
      format: '9max',
    });
  });
});

describe('parseDrillPause: malformed data', () => {
  it('gives null for anything that is not a whole record', () => {
    const cases: Array<string | null> = [
      null,
      '',
      'not json',
      '[]',
      '"text"',
      'null',
      '7',
      '{}',
      JSON.stringify({ ...goodRecord(), version: 2 }),
      JSON.stringify({ ...goodRecord(), version: '1' }),
      'x'.repeat(20_000),
      `[${'['.repeat(4000)}${']'.repeat(4000)}]`,
    ];
    for (const raw of cases) expect(parseDrillPause(raw), String(raw).slice(0, 30)).toBeNull();
  });

  it('refuses a bad kind, setup or seed', () => {
    expect(parse({ kind: 'weird' })).toBeNull();
    expect(parse({ kind: undefined })).toBeNull();
    expect(parse({ setup: { seat: 'XX', openSizeBb: 2.5 } })).toBeNull();
    expect(parse({ setup: { seat: 'CO', openSizeBb: 9 } })).toBeNull();
    expect(parse({ setup: { seat: 'UTG+1', openSizeBb: 2.5 } })).toBeNull();
    expect(parse({ setup: 'CO' })).toBeNull();
    for (const seed of [-1, 1.5, 2 ** 32, '5', null, Number.NaN, Infinity]) {
      expect(parse({ seed }), String(seed)).toBeNull();
    }
  });

  it('refuses an answer list with any bad entry, because a gap would shift the rest', () => {
    expect(parse({ answers: 'x' })).toBeNull();
    expect(parse({ answers: [{ cardId: 'CO@2.5:AA', choice: 'call' }] })).toBeNull();
    expect(parse({ answers: [{ cardId: 7, choice: 'raise' }] })).toBeNull();
    expect(parse({ answers: [{ cardId: '', choice: 'raise' }] })).toBeNull();
    expect(parse({ answers: [{ cardId: 'x'.repeat(41), choice: 'raise' }] })).toBeNull();
    expect(parse({ answers: [null] })).toBeNull();
    expect(parse({ answers: Array.from({ length: 101 }, () => ({ cardId: 'a', choice: 'raise' })) })).toBeNull();
  });

  it('refuses a review session with no usable hand', () => {
    expect(parse({ kind: 'review' })).toBeNull();
    expect(parse({ kind: 'review', targets: [] })).toBeNull();
    expect(parse({ kind: 'review', targets: [{ seat: 'CO', openSizeBb: 2.5, hand: 'ZZ' }] })).toBeNull();
    expect(parse({ kind: 'review', targets: 'CO' })).toBeNull();
  });

  it('reads offerShown only when it is true', () => {
    for (const value of [false, 1, 'true', null, undefined, {}, []]) {
      expect(parse({ offerShown: value })?.offerShown, String(value)).toBe(false);
    }
    expect(parse({ offerShown: true })?.offerShown).toBe(true);
  });

  it('keeps at most 50 review hands', () => {
    const targets = Array.from({ length: 80 }, () => ({ seat: 'CO', openSizeBb: 2.5, hand: 'AKs' }));
    expect(parse({ kind: 'review', targets })?.targets).toHaveLength(50);
  });

  it('does not copy unknown fields and ignores targets on a normal session', () => {
    const result = parse({ isAdmin: true, extra: { deep: 1 }, targets: [{ seat: 'CO', openSizeBb: 2.5, hand: 'AKs' }] });
    expect(result).not.toBeNull();
    expect(Object.keys(result ?? {}).sort()).toEqual(['answers', 'kind', 'offerShown', 'seed', 'setup']);
  });

  it('is not polluted by poisoned keys', () => {
    const raw =
      '{"version":1,"kind":"normal","__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},' +
      '"setup":{"__proto__":{"seat":"CO"},"seat":"all","openSizeBb":2.5},"seed":1,"answers":[]}';
    const result = parseDrillPause(raw);
    expect(result?.setup).toEqual({ seat: 'all', openSizeBb: 2.5 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(parseDrillPause('{"version":1,"__proto__":{"kind":"normal"}}')).toBeNull();
  });

  it('never throws, whatever the text', () => {
    const texts = ['{', '{"version":1,"kind":', '\u0000', '{"version":1,"answers":{"length":5}}', '{"version":1,"setup":{"seat":{"toString":1}}}'];
    for (const raw of texts) expect(() => parseDrillPause(raw)).not.toThrow();
  });
});

describe('storage', () => {
  it('keeps the pause in sessionStorage under the plan key', () => {
    const store = new FakeStorage();
    stubStorage(store);
    expect(DRILL_PAUSE_KEY).toBe('opengto.drillPause.v1');
    const pause = pauseOf(NORMAL_ORIGIN, play(normalSession(), 3), true);
    expect(saveDrillPause(pause)).toBe(true);
    expect([...store.data.keys()]).toEqual([DRILL_PAUSE_KEY]);
    expect(loadDrillPause()).toEqual(pause);
    clearDrillPause();
    expect(loadDrillPause()).toBeNull();
    expect(store.data.size).toBe(0);
  });

  it('reads nothing, and does not throw, when storage is blocked', () => {
    stubStorage(new Error('blocked'));
    expect(loadDrillPause()).toBeNull();
    expect(saveDrillPause(pauseOf(NORMAL_ORIGIN, normalSession(), false))).toBe(false);
    expect(() => clearDrillPause()).not.toThrow();
  });

  it('reads nothing when the stored value is not text or is damaged', () => {
    const store = new FakeStorage();
    stubStorage(store);
    store.data.set(DRILL_PAUSE_KEY, '{"version":1,"kind":"normal"');
    expect(loadDrillPause()).toBeNull();
    stubStorage({ getItem: () => 42 });
    expect(loadDrillPause()).toBeNull();
  });
});

describe('rebuildSession', () => {
  it('rebuilds the same session by replaying the answers, second looks included', () => {
    const played = play(normalSession(), 9);
    const pause = pauseOf(NORMAL_ORIGIN, played, false);
    const restored = parseDrillPause(JSON.stringify({ version: 1, ...pause }));
    expect(restored).not.toBeNull();
    expect(rebuildSession(restored as DrillPause, charts)).toEqual(played);
  });

  it('rebuilds a session that has not started and one that has finished', () => {
    const fresh = normalSession();
    expect(rebuildSession(pauseOf(NORMAL_ORIGIN, fresh, false), charts)).toEqual(fresh);
    const finished = play(fresh, 200);
    expect(nextCard(finished)).toBeNull();
    expect(rebuildSession(pauseOf(NORMAL_ORIGIN, finished, false), charts)).toEqual(finished);
  });

  it('rebuilds a review session from its stored hands', () => {
    const targets = [
      { seat: 'CO', format: '6max', openSizeBb: 2.5, hand: 'AKs' },
      { seat: 'BTN', format: '6max', openSizeBb: 2.5, hand: '72o' },
      { seat: 'CO', format: '6max', openSizeBb: 2.5, hand: 'T9s' },
    ] as const;
    const origin: DrillOrigin = { kind: 'review', setup: SETUP, seed: SEED, targets: [...targets] };
    const played = play(buildReviewSession(targets, charts, SEED), 2);
    const rebuilt = rebuildSession(pauseOf(origin, played, true), charts);
    expect(rebuilt).toEqual(played);
  });

  it('does not touch progress: it only calls the pure answer function', () => {
    const store = new FakeStorage();
    stubStorage(store);
    rebuildSession(pauseOf(NORMAL_ORIGIN, play(normalSession(), 5), false), charts);
    expect(store.data.size).toBe(0);
  });

  it('gives null when a replayed card does not match, so the setup shows', () => {
    const pause = pauseOf(NORMAL_ORIGIN, play(normalSession(), 4), false);
    const wrong = { ...pause, answers: [{ cardId: 'CO@2.5:ZZ', choice: 'raise' as const }, ...pause.answers.slice(1)] };
    expect(rebuildSession(wrong, charts)).toBeNull();
    expect(rebuildSession({ ...pause, seed: SEED + 1 }, charts)).toBeNull();
  });

  it('gives null when no cards can be built', () => {
    expect(rebuildSession(pauseOf(NORMAL_ORIGIN, normalSession(), false), [])).toBeNull();
    const review: DrillPause = {
      kind: 'review',
      setup: SETUP,
      seed: SEED,
      targets: [{ seat: 'CO', format: '9max', openSizeBb: 2.5, hand: 'AKs' }],
      answers: [],
      offerShown: false,
    };
    expect(rebuildSession(review, charts)).toBeNull();
  });
});

describe('pauseOf', () => {
  it('records the answers in order and the offer flag', () => {
    const session = play(normalSession(), 3);
    const pause = pauseOf(NORMAL_ORIGIN, session, true);
    expect(pause.answers).toEqual(session.attempts.map((a) => ({ cardId: a.card.id, choice: a.answer })));
    expect(pause.offerShown).toBe(true);
    expect(pause.seed).toBe(SEED);
  });
});
