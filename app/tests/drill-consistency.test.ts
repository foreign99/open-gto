import type { PreflopDataset } from '@schema/preflop.types';
import { ALL_CANONICAL_HANDS } from '@schema/preflop.types';
import { afterEach, describe, expect, it } from 'vitest';
import cash6Max from '../src/data/preflop/cash-6max-100bb.json';
import mtt9Max40 from '../src/data/preflop/mtt-9max-40bb.json';
import { validatePreflopDataset } from '../../schema/validate-preflop';
import { classifyOpen } from '../src/lib/charts';
import {
  answer,
  buildSession,
  describeRaiseFrequency,
  drillChartsFromDataset,
  gradeAnswer,
  gradeCard,
  nextCard,
  summarise,
  type DrillChart,
  type OpenAnswer,
} from '../src/lib/drill';
import { describeFrequency } from '../src/lib/explain';
import { explainHand } from '../src/lib/explain';
import {
  applyAnswer,
  emptyProgress,
  loadProgress,
  parseProgress,
  recordAnswer,
  resetProgress,
  storageAvailable,
  type AnswerRecord,
} from '../src/lib/progress';

const placeholder = cash6Max as unknown as PreflopDataset;
/** A chart set that still holds facing-a-raise charts, where a call share is allowed. */
const withFacingCharts = mtt9Max40 as unknown as PreflopDataset;
const SAMPLE_HANDS = ['AA', '22', 'AKs', 'T9s', '72s', 'AQo', 'KJo', '84o', 'A5s'];
const EDGES = [5, 25, 50, 75, 95];
/** Value each plain-word phrase stands for, to check they are honest. */
const PHRASE_VALUE: Record<string, number> = {
  'about one time in twenty': 5,
  'about one time in ten': 10,
  'about one time in seven': 14.3,
  'about one time in five': 20,
  'about one time in four': 25,
  'about one time in three': 33.3,
  'about two times in five': 40,
  'about half the time': 50,
  'about three times in five': 60,
  'about two times in three': 66.7,
  'about three times in four': 75,
  'about four times in five': 80,
  'about six times in seven': 85.7,
  'about nine times in ten': 90,
  'about nineteen times in twenty': 95,
};

describe('grade, chart state and wording never contradict each other', () => {
  it('holds for every raise frequency from 0 to 100 in steps of 0.1, both answers', () => {
    for (let i = 0; i <= 1000; i++) {
      const p = i / 10;
      const sentence = describeRaiseFrequency(p);
      const words = describeFrequency(p);
      const lines = SAMPLE_HANDS.map((hand) =>
        explainHand({ seat: 'CO', hand, raisePct: p, openSizeBb: 2.5 }),
      );
      const all = [sentence, ...lines];
      const state = classifyOpen(p);

      for (const text of all) {
        if (p < 99.5) expect(text, `${p}: ${text}`).not.toMatch(/(?<!almost )every time|(?<!almost )an automatic raise/);
        if (p > 0.5) expect(text, `${p}: ${text}`).not.toMatch(/(?<!almost )\bnever\b/i);
        // Only the one plain-word phrase for this value may appear.
        for (const phrase of Object.keys(PHRASE_VALUE)) {
          if (phrase !== words) expect(text, `${p}: ${text}`).not.toContain(phrase);
        }
      }
      if (words in PHRASE_VALUE) {
        expect(Math.abs(PHRASE_VALUE[words] - p), `${p} ${words}`).toBeLessThanOrEqual(5.1);
        expect(sentence).toContain(words);
      }

      const shown = Number(/\((\d+(?:\.\d)?)%\)/.exec(sentence)?.[1]);
      expect(Number.isNaN(shown), sentence).toBe(false);
      for (const edge of EDGES) {
        expect(shown >= edge, `${p} shown ${shown} edge ${edge}`).toBe(p >= edge - 1e-9);
      }

      const raise = gradeAnswer(p, 'raise');
      const fold = gradeAnswer(p, 'fold');
      if (state === 'always') expect(['best', 'fine']).toContain(raise);
      if (state === 'never') expect(['best', 'fine']).toContain(fold);
      if (p >= 99.5) expect(raise).toBe('best');
      if (p <= 0.5) expect(fold).toBe('best');
      // Wording and grade agree at the edges that matter to the learner.
      if (p >= 95 && p < 99.5) expect(words).toBe('almost every time');
      if (p > 0.5 && p <= 5) expect(words).toBe('almost never');
      if (p > 5 && p < 95) expect(raise === 'mistake' || fold === 'mistake').toBe(false);
    }
  });

  it('says nothing about how the size changes the frequency', () => {
    for (const size of [2, 2.5, 3]) {
      for (const hand of ALL_CANONICAL_HANDS) {
        const text = explainHand({ seat: 'BTN', hand, raisePct: 40, openSizeBb: size });
        expect(text, text).not.toMatch(/raised a little more|more often/i);
      }
    }
  });
});

describe('all-in and call shares', () => {
  function datasetWith(hand: string, freq: { raise: number; allin?: number; call: number; fold: number }) {
    const clone = structuredClone(placeholder);
    const chart = clone.charts.find((c) => c.situation === 'open' && c.heroSeat === 'CO' && c.openSizeBb === 2.5)!;
    chart.hands[hand] = freq;
    return drillChartsFromDataset(clone).find((c) => c.seat === 'CO' && c.openSizeBb === 2.5)!;
  }
  const cardFor = (chart: DrillChart, hand: string) => {
    for (let seed = 1; seed < 400; seed++) {
      const card = buildSession([chart], seed, 169).cards.find((c) => c.hand === hand);
      if (card) return card;
    }
    throw new Error('hand not dealt');
  };

  it('treats raise plus all-in as the raise and grades fold against the real fold share', () => {
    const split = cardFor(datasetWith('AKs', { raise: 50, allin: 50, call: 0, fold: 0 }), 'AKs');
    expect(split.raisePct).toBe(100);
    expect(split.foldPct).toBe(0);
    expect(gradeCard(split, 'raise')).toBe('best');
    expect(gradeCard(split, 'fold')).toBe('mistake');
    const allIn = cardFor(datasetWith('AKs', { raise: 0, allin: 100, call: 0, fold: 0 }), 'AKs');
    expect(gradeCard(allIn, 'raise')).toBe('best');
    expect(gradeCard(allIn, 'fold')).toBe('mistake');
    const small = cardFor(datasetWith('AKs', { raise: 40, allin: 0.4, call: 0, fold: 59.6 }), 'AKs');
    expect(small.raisePct).toBeCloseTo(40.4);
    expect(gradeCard(small, 'fold')).toBe('best');
  });

  it('grades against the fold share when something other than raise and fold exists', () => {
    // raise 40, call 40, fold 20: fold is chosen only 20% of the time.
    expect(gradeAnswer(40, 'fold', 20)).toBe('rarely');
    expect(gradeAnswer(40, 'raise', 20)).toBe('fine');
    expect(gradeAnswer(10, 'fold', 60)).toBe('best');
  });

  it('is rejected by the validator when an opening chart has a call share', () => {
    expect(validatePreflopDataset(placeholder).valid).toBe(true);
    const broken = structuredClone(placeholder);
    const open = broken.charts.find((c) => c.situation === 'open')!;
    open.hands.AKs = { raise: 40, call: 20, fold: 40 };
    const result = validatePreflopDataset(broken);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.path.includes('AKs') && /call/i.test(e.message))).toBe(true);
    const notOpen = structuredClone(withFacingCharts);
    const facing = notOpen.charts.find((c) => c.situation === 'facing-open')!;
    facing.hands.AKs = { raise: 40, call: 20, fold: 40 };
    expect(validatePreflopDataset(notOpen).valid).toBe(true);
  });
});

describe('a missed last card', () => {
  const clear: DrillChart = {
    seat: 'CO',
    openSizeBb: 2.5,
    raiseLabel: 'Raise to 2.5bb',
    raisePct: Object.fromEntries(ALL_CANONICAL_HANDS.map((h, i) => [h, i % 2 === 0 ? 100 : 0])),
  };

  it('is not asked again: it goes to the summary as a miss', () => {
    const session = buildSession([clear], 4, 1);
    const card = nextCard(session)!;
    const wrong: OpenAnswer = card.raisePct >= 50 ? 'fold' : 'raise';
    const after = answer(session, card.id, wrong);
    expect(after.queue).toHaveLength(0);
    expect(after.attempts).toHaveLength(1);
    expect(summarise(after).missed).toHaveLength(1);
    expect(summarise(after).missed[0].retryGrade).toBeNull();
  });
});

describe('the clear-case floor', () => {
  it('uses hands at 99.5% and above, and 0.5% and below, when there are enough', () => {
    const chart: DrillChart = {
      seat: 'BTN',
      openSizeBb: 2.5,
      raiseLabel: 'Raise to 2.5bb',
      raisePct: Object.fromEntries(
        ALL_CANONICAL_HANDS.map((h, i) => [h, i < 10 ? 100 : i < 40 ? 97 : i < 50 ? 0 : i < 80 ? 3 : 50]),
      ),
    };
    for (let seed = 1; seed <= 60; seed++) {
      const cards = buildSession([chart], seed).cards;
      expect(cards.filter((c) => c.raisePct >= 99.5).length).toBeGreaterThanOrEqual(4);
      expect(cards.filter((c) => c.raisePct <= 0.5).length).toBeGreaterThanOrEqual(4);
    }
  });

  it('falls back to always and never when there are too few truly clear hands', () => {
    const chart: DrillChart = {
      seat: 'BTN',
      openSizeBb: 2.5,
      raiseLabel: 'Raise to 2.5bb',
      raisePct: Object.fromEntries(
        ALL_CANONICAL_HANDS.map((h, i) => [h, i < 2 ? 100 : i < 40 ? 97 : i < 41 ? 0 : i < 80 ? 3 : 50]),
      ),
    };
    for (let seed = 1; seed <= 30; seed++) {
      const cards = buildSession([chart], seed).cards;
      expect(cards.filter((c) => c.raisePct >= 95).length).toBeGreaterThanOrEqual(4);
      expect(cards.filter((c) => c.raisePct <= 5).length).toBeGreaterThanOrEqual(4);
    }
  });
});

const miss: AnswerRecord = {
  seat: 'CO',
  openSizeBb: 2.5,
  hand: 'KTo',
  raisePct: 60,
  answer: 'fold',
  grade: 'mistake',
  firstAttempt: true,
};

describe('progress when storage misbehaves', () => {
  const original = (globalThis as { window?: unknown }).window;
  afterEach(() => {
    (globalThis as { window?: unknown }).window = original;
  });

  it('keeps accumulating in memory when storage throws on read and on write', () => {
    const boom = () => {
      throw new Error('blocked');
    };
    (globalThis as { window?: unknown }).window = {
      localStorage: { getItem: boom, setItem: boom, removeItem: boom },
    };
    expect(storageAvailable()).toBe(false);
    expect(loadProgress()).toEqual(emptyProgress());
    let progress = loadProgress();
    for (let i = 0; i < 3; i++) {
      const result = recordAnswer(progress, i === 1 ? { ...miss, grade: 'fine' } : miss);
      expect(result.saved).toBe(false);
      progress = result.progress;
    }
    expect(progress.buckets['CO@2.5']).toEqual({ best: 0, fine: 1, rarely: 0, mistake: 2 });
    expect(() => resetProgress()).not.toThrow();
  });

  it('works without any window at all', () => {
    (globalThis as { window?: unknown }).window = undefined;
    const result = recordAnswer(emptyProgress(), miss);
    expect(result.saved).toBe(false);
    expect(result.progress.buckets['CO@2.5'].mistake).toBe(1);
  });

  it('saves and reads back when storage works', () => {
    const store = new Map<string, string>();
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    };
    const result = recordAnswer(emptyProgress(), miss, 't1');
    expect(result.saved).toBe(true);
    expect(loadProgress()).toEqual(result.progress);
    expect(storageAvailable()).toBe(true);
  });
});

describe('hostile stored progress', () => {
  const entry = applyAnswer(emptyProgress(), miss, 't1').review[0];

  it('keeps only known buckets, whole counts and honest review entries', () => {
    const raw = `{
      "version": 1,
      "__proto__": { "polluted": true },
      "buckets": {
        "__proto__": { "best": 1, "fine": 1, "rarely": 1, "mistake": 1 },
        "constructor": { "best": 1, "fine": 1, "rarely": 1, "mistake": 1 },
        "BB@2.5": { "best": 1, "fine": 1, "rarely": 1, "mistake": 1 },
        "CO@4": { "best": 1, "fine": 1, "rarely": 1, "mistake": 1 },
        "UTG@2": { "best": 1.5, "fine": 0, "rarely": 0, "mistake": 0 },
        "HJ@2": { "best": 1e12, "fine": 0, "rarely": 0, "mistake": 0 },
        "CO@3": { "best": -1, "fine": 0, "rarely": 0, "mistake": 0 },
        "BTN@3": { "best": "7", "fine": 0, "rarely": 0, "mistake": 0 },
        "CO@2.5": { "best": 3, "fine": 2, "rarely": 1, "mistake": 4 }
      },
      "review": [
        ${JSON.stringify({ ...entry, grade: 'best' })},
        ${JSON.stringify({ ...entry, grade: 'fine' })},
        ${JSON.stringify({ ...entry, raisePct: 150 })},
        ${JSON.stringify({ ...entry, raisePct: -1 })},
        ${JSON.stringify({ ...entry, openSizeBb: 4 })},
        ${JSON.stringify({ ...entry, hand: '__proto__' })},
        ${JSON.stringify({ ...entry, hand: 'ZZ' })},
        ${JSON.stringify({ ...entry, seat: 'BB' })},
        ${JSON.stringify({ ...entry, correctSince: 99 })},
        ${JSON.stringify({ ...entry, hand: 'J9s' })}
      ]
    }`;
    const parsed = parseProgress(raw);
    expect(Object.keys(parsed.buckets)).toEqual(['CO@2.5']);
    expect(parsed.buckets['CO@2.5']).toEqual({ best: 3, fine: 2, rarely: 1, mistake: 4 });
    expect(parsed.review.map((e) => e.hand)).toEqual(['KTo', 'J9s']);
    expect(parsed.review[0].correctSince).toBe(1);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(parsed.buckets)).toBe(Object.prototype);
    expect(parsed.buckets.constructor).toBe(Object);
  });
});
