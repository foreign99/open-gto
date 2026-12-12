/**
 * The rules of "Drill one spot": which hands are dealt and how often, how an answer is graded,
 * and the score of a session. Pure; randomness comes in as an `Rng`. No React in here.
 *
 * Grading: the action the solve plays most is the best play. Any other action the solve plays
 * at least 5% of the time is fine and keeps the streak. An action under 5% is a miss: a "small
 * miss" when it costs under 0.05 big blinds, otherwise a "mistake". A chart with no values
 * grades on frequency alone, and a miss there is a mistake.
 */
import type { Rng } from './drill';
import { mostPlayedOf, type DrillSpot, type SpotAction, type SpotHand } from './drill-spot';

/** An action played at least this often (percent) is fine. */
export const FINE_SHARE_PCT = 5;
/** A miss costing less than this many big blinds is a small miss. */
export const SMALL_MISS_BB = 0.05;
/** This many answers in a row that keep the streak mark the spot learned. */
export const LEARNED_STREAK = 20;

export type DealMode = 'all' | 'close' | 'missed';

export type Outcome = 'best' | 'fine' | 'small-miss' | 'mistake';

export interface Verdict {
  outcome: Outcome;
  /** True for best and fine. */
  keepsStreak: boolean;
  chosen: SpotAction;
  mostPlayed: SpotAction;
  /** How often the solve plays the chosen action, 0 to 100. */
  chosenPct: number;
  /** Big blinds the chosen action gives up against the best valued action. Null with no values. */
  costBb: number | null;
  /** The action with the highest value. Null with no values. */
  bestValueAction: SpotAction | null;
}

/** The highest valued action, or null when the hand has no values. A tie goes to the less aggressive action. */
export function bestValueAction(hand: Pick<SpotHand, 'ev'>): SpotAction | null {
  if (!hand.ev) return null;
  let best: SpotAction | null = null;
  let top = -Infinity;
  for (const action of ['fold', 'call', 'raise', 'allin'] as const) {
    const value = hand.ev[action];
    if (value !== undefined && value > top) {
      best = action;
      top = value;
    }
  }
  return best;
}

/** Grades one answer. */
export function gradeSpotAnswer(hand: SpotHand, chosen: SpotAction): Verdict {
  const mostPlayed = mostPlayedOf(hand);
  const chosenPct = hand.shares[chosen] ?? 0;
  const bestValue = bestValueAction(hand);
  const ev = hand.ev;
  const chosenEv = ev?.[chosen];
  const bestEv = bestValue && ev ? ev[bestValue] : undefined;
  const costBb = bestEv !== undefined && chosenEv !== undefined ? Math.max(0, bestEv - chosenEv) : null;
  const base = { chosen, mostPlayed, chosenPct, costBb, bestValueAction: bestValue };
  if (chosen === mostPlayed) return { ...base, outcome: 'best', keepsStreak: true };
  if (chosenPct >= FINE_SHARE_PCT) return { ...base, outcome: 'fine', keepsStreak: true };
  const small = costBb !== null && costBb < SMALL_MISS_BB;
  return { ...base, outcome: small ? 'small-miss' : 'mistake', keepsStreak: false };
}

// ---------------------------------------------------------------------------
// Dealing
// ---------------------------------------------------------------------------

/** How often a hand is dealt compared with the others: the combos the hand has, times how often it reaches the spot. */
export function dealWeight(hand: Pick<SpotHand, 'combos' | 'reach'>): number {
  return hand.combos * hand.reach;
}

/** The hands a deal mode draws from. A mode with nothing in it is the whole chart. */
export function dealPool(spot: DrillSpot, mode: DealMode, missed: ReadonlySet<string>): SpotHand[] {
  const all = Object.values(spot.hands);
  const pool =
    mode === 'close' ? all.filter((hand) => hand.close) : mode === 'missed' ? all.filter((hand) => missed.has(hand.hand)) : all;
  return pool.length > 0 ? pool : all;
}

/**
 * One hand from the pool, picked by weight. The hand just dealt is left out when there is
 * another to deal, so the same hand never comes twice in a row.
 */
export function pickHand(pool: readonly SpotHand[], previous: string | null, rng: Rng): SpotHand {
  const others = pool.length > 1 ? pool.filter((hand) => hand.hand !== previous) : pool;
  const total = others.reduce((sum, hand) => sum + dealWeight(hand), 0);
  let point = rng.next() * total;
  for (const hand of others) {
    point -= dealWeight(hand);
    if (point < 0) return hand;
  }
  return others[others.length - 1];
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

/** How a hand is drawn on the "My answers" chart. */
export type AnswerMark = 'good' | 'ok' | 'bad';

export interface SpotSession {
  /** Answers in a row that kept the streak. */
  streak: number;
  /** Answers given. */
  count: number;
  /** Answers that kept the streak. */
  right: number;
  /** The latest answer on each hand. */
  marks: Record<string, AnswerMark>;
  /** Hands missed and not yet answered well, in the order they were missed. */
  missed: string[];
  learned: boolean;
}

export function newSession(learned = false): SpotSession {
  return { streak: 0, count: 0, right: 0, marks: {}, missed: [], learned };
}

export function markOf(outcome: Outcome): AnswerMark {
  return outcome === 'best' ? 'good' : outcome === 'fine' ? 'ok' : 'bad';
}

/** The session after one graded answer. */
export function recordVerdict(session: SpotSession, hand: string, verdict: Verdict): SpotSession {
  const streak = verdict.keepsStreak ? session.streak + 1 : 0;
  const missed = verdict.keepsStreak ? session.missed.filter((name) => name !== hand) : session.missed.includes(hand) ? session.missed : [...session.missed, hand];
  return {
    streak,
    count: session.count + 1,
    right: session.right + (verdict.keepsStreak ? 1 : 0),
    marks: { ...session.marks, [hand]: markOf(verdict.outcome) },
    missed,
    learned: session.learned || streak >= LEARNED_STREAK,
  };
}

/** Whole-number accuracy, 0 before the first answer. */
export function accuracyPct(session: Pick<SpotSession, 'count' | 'right'>): number {
  return session.count === 0 ? 0 : Math.round((100 * session.right) / session.count);
}

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

/** "Best play.", "Fine. ...", "Small miss. ...", "Mistake. ...". The first sentence of the verdict. */
export function verdictTitle(verdict: Verdict, name: (action: SpotAction) => string): string {
  const play = name(verdict.mostPlayed);
  switch (verdict.outcome) {
    case 'best':
      return 'Best play.';
    case 'fine':
      return `Fine. The solver also plays ${name(verdict.chosen).toLowerCase()} here ${Math.round(verdict.chosenPct)}% of the time.`;
    case 'small-miss':
      return `Small miss. ${play} is the play.`;
    case 'mistake':
      return `Mistake. ${play} is the play.`;
  }
}
