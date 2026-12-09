import { describe, expect, it } from 'vitest';
import {
  canShowFirstDrillNote,
  canShowStruggleOffer,
  firstAttemptGrades,
  hasUnpassedDependency,
  OFFER_PAUSE_MS,
  type StruggleOfferInput,
} from '../src/lib/basics-offer';
import { emptyBasicsProgress, type BasicsProgress } from '../src/lib/basics-progress';
import type { Grade } from '../src/lib/drill';

const NOW = Date.parse('2026-12-09T12:00:00.000Z');
const AT = '2026-12-01T00:00:00.000Z';

const MISS: Grade = 'mistake';
const RARE: Grade = 'rarely';
const OK: Grade = 'best';
const FINE: Grade = 'fine';

function progress(change: Partial<BasicsProgress> = {}): BasicsProgress {
  return { ...emptyBasicsProgress(), ...change };
}

function input(change: Partial<StruggleOfferInput> = {}): StruggleOfferInput {
  return {
    progress: progress(),
    ladder: ['seats', 'chart'],
    dependsOn: ['seats', 'chart'],
    offerShown: false,
    firstAttempts: [MISS, MISS, MISS],
    now: NOW,
    ...change,
  };
}

describe('canShowStruggleOffer: the misses', () => {
  it('shows after three misses in three hands', () => {
    expect(canShowStruggleOffer(input())).toBe(true);
  });

  it('counts both "rarely right" and "mistake" as misses', () => {
    expect(canShowStruggleOffer(input({ firstAttempts: [RARE, MISS, RARE] }))).toBe(true);
  });

  it('does not count best or fine', () => {
    expect(canShowStruggleOffer(input({ firstAttempts: [MISS, OK, MISS, FINE, OK] }))).toBe(false);
  });

  it('needs three, not two', () => {
    expect(canShowStruggleOffer(input({ firstAttempts: [MISS, MISS] }))).toBe(false);
    expect(canShowStruggleOffer(input({ firstAttempts: [OK, OK, MISS, MISS, OK] }))).toBe(false);
  });

  it('shows with three misses spread across the last five', () => {
    expect(canShowStruggleOffer(input({ firstAttempts: [OK, MISS, OK, MISS, MISS] }))).toBe(true);
  });

  it('looks only at the last five: older misses do not count', () => {
    expect(canShowStruggleOffer(input({ firstAttempts: [MISS, MISS, MISS, OK, OK, OK, MISS] }))).toBe(false);
  });

  it('is false with no answers', () => {
    expect(canShowStruggleOffer(input({ firstAttempts: [] }))).toBe(false);
  });
});

describe('canShowStruggleOffer: once per session', () => {
  it('is false once the offer was shown in this session, however many misses', () => {
    expect(canShowStruggleOffer(input({ offerShown: true, firstAttempts: [MISS, MISS, MISS, MISS, MISS] }))).toBe(false);
  });
});

describe('canShowStruggleOffer: dismissals', () => {
  it('is false after two "Not now" answers, however long ago', () => {
    const old = '2026-01-01T00:00:00.000Z';
    expect(canShowStruggleOffer(input({ progress: progress({ offer: { dismissed: 2, lastDismissedAt: old } }) }))).toBe(false);
    expect(canShowStruggleOffer(input({ progress: progress({ offer: { dismissed: 7, lastDismissedAt: null } }) }))).toBe(false);
  });

  it('stays away for 7 days after a "Not now"', () => {
    const justUnder = new Date(NOW - OFFER_PAUSE_MS + 1).toISOString();
    const offer = (at: string) => progress({ offer: { dismissed: 1, lastDismissedAt: at } });
    expect(canShowStruggleOffer(input({ progress: offer(justUnder) }))).toBe(false);
    expect(canShowStruggleOffer(input({ progress: offer(new Date(NOW - 1000).toISOString()) }))).toBe(false);
  });

  it('comes back at exactly 7 days', () => {
    const exactly = new Date(NOW - OFFER_PAUSE_MS).toISOString();
    expect(canShowStruggleOffer(input({ progress: progress({ offer: { dismissed: 1, lastDismissedAt: exactly } }) }))).toBe(true);
  });

  it('is not hidden by a "Not now" time in the future', () => {
    for (const at of [new Date(NOW + 60_000).toISOString(), '+275760-09-13T00:00:00.000Z']) {
      expect(canShowStruggleOffer(input({ progress: progress({ offer: { dismissed: 1, lastDismissedAt: at } }) }))).toBe(true);
    }
  });

  it('is not hidden by a time that does not parse', () => {
    const offer = { dismissed: 1, lastDismissedAt: 'not a time' };
    expect(canShowStruggleOffer(input({ progress: progress({ offer }) }))).toBe(true);
  });

  it('shows after one old "Not now"', () => {
    expect(canShowStruggleOffer(input({ progress: progress({ offer: { dismissed: 1, lastDismissedAt: AT } }) }))).toBe(true);
  });
});

describe('canShowStruggleOffer: the lessons', () => {
  const passedAt = (...ids: string[]) => progress({ passed: Object.fromEntries(ids.map((id) => [id, AT])) });

  it('is false once every lesson the screen depends on is passed', () => {
    expect(canShowStruggleOffer(input({ progress: passedAt('seats', 'chart') }))).toBe(false);
  });

  it('shows while one of them is not passed', () => {
    expect(canShowStruggleOffer(input({ progress: passedAt('seats') }))).toBe(true);
  });

  it('ignores a dependency that is not in the ladder', () => {
    expect(canShowStruggleOffer(input({ ladder: ['seats'], progress: passedAt('seats') }))).toBe(false);
    expect(canShowStruggleOffer(input({ ladder: ['seats'], progress: passedAt() }))).toBe(true);
  });

  it('is false with no lessons at all', () => {
    expect(canShowStruggleOffer(input({ ladder: [] }))).toBe(false);
  });

  it('is false when the screen depends on nothing', () => {
    expect(canShowStruggleOffer(input({ dependsOn: [] }))).toBe(false);
  });

  it('does not treat a pass for an id outside the ladder as a pass', () => {
    expect(hasUnpassedDependency(passedAt('other'), ['seats'], ['seats'])).toBe(true);
  });
});

describe('canShowFirstDrillNote', () => {
  const base = { hasAnswers: false, progress: progress(), ladder: ['seats'] };

  it('shows on a first visit with lessons to open', () => {
    expect(canShowFirstDrillNote(base)).toBe(true);
  });

  it('is gone once a hand was answered', () => {
    expect(canShowFirstDrillNote({ ...base, hasAnswers: true })).toBe(false);
  });

  it('is gone once a lesson was opened', () => {
    expect(canShowFirstDrillNote({ ...base, progress: progress({ opened: true }) })).toBe(false);
  });

  it('is not shown with no lessons', () => {
    expect(canShowFirstDrillNote({ ...base, ladder: [] })).toBe(false);
  });
});

describe('firstAttemptGrades', () => {
  it('keeps first attempts only, in order: a second look at a missed hand does not count', () => {
    const attempts = [
      { attemptNo: 1, grade: MISS },
      { attemptNo: 1, grade: OK },
      { attemptNo: 2, grade: OK },
      { attemptNo: 1, grade: RARE },
      { attemptNo: 2, grade: MISS },
    ] as const;
    expect(firstAttemptGrades(attempts)).toEqual([MISS, OK, RARE]);
  });
});

describe('the "Not now" pause', () => {
  it('is seven days', () => {
    // Pinned in days, not through the constant, so a change to the constant shows here.
    const DAY = 24 * 60 * 60 * 1000;
    const at = (days: number) => new Date(NOW - days * DAY).toISOString();
    const after = (days: number) => canShowStruggleOffer(input({ progress: progress({ offer: { dismissed: 1, lastDismissedAt: at(days) } }) }));
    expect(after(6.99)).toBe(false);
    expect(after(7)).toBe(true);
    expect(OFFER_PAUSE_MS).toBe(7 * DAY);
  });
});
