import {
  ALL_CANONICAL_HANDS,
  getComboCount,
  getOpeningSeatsForFormat,
  getSeatsForFormat,
  SEATS_9MAX,
  type PreflopDataset,
  type Seat,
  type TableFormat,
} from '@schema/preflop.types';
import { classifyOpen, raiseFrequency } from './charts';
import { describeFrequency, describePercent } from './explain';
import type { AnyOpeningSeat } from './preflop';

/** What the player chose when folded to in an opening spot. */
export type OpenAnswer = 'raise' | 'fold';

/**
 * How good an answer was, by how often the solver takes that action with the hand:
 * best (50% or more), fine (25% to under 50%), rarely (5% to under 25%, "rarely right"),
 * mistake (under 5%). On a close decision the other action is never graded below fine.
 */
export type Grade = 'best' | 'fine' | 'rarely' | 'mistake';

export type GradeCounts = Record<Grade, number>;

export function emptyGradeCounts(): GradeCounts {
  return { best: 0, fine: 0, rarely: 0, mistake: 0 };
}

/**
 * Grades an answer. `raisePct` is how often the solver raises the hand, 0 to 100 (all-in
 * counts as a raise when opening). The frequency of the chosen action is `raisePct` for a
 * raise and the real fold share for a fold, `foldPct`, which defaults to `100 - raisePct`
 * when the chart has no other action. `isClose` is true for a hand the chart marks as a close
 * decision: raising and folding are worth almost the same there, so the less frequent action
 * is graded fine instead of rarely right or a mistake, even when the solver shows it at 0%.
 * Pure; values outside 0 to 100 are clamped.
 */
export function gradeAnswer(
  raisePct: number,
  answer: OpenAnswer,
  foldPct?: number,
  isClose = false,
): Grade {
  return gradeFrequency(answerFrequency(raisePct, answer, foldPct), isClose);
}

/**
 * The grade of an answer from how often the solver takes the chosen action, 0 to 100. Shared
 * by every drill: best at 50 and up, fine at 25 and up or on a close decision, rarely right
 * at 5 and up, otherwise a mistake.
 */
export function gradeFrequency(chosen: number, isClose = false): Grade {
  if (chosen >= 50) return 'best';
  if (chosen >= 25 || isClose) return 'fine';
  if (chosen >= 5) return 'rarely';
  return 'mistake';
}

/** `best` and `fine` count as right in every summary; `rarely` and `mistake` do not. */
export function isCorrect(grade: Grade): boolean {
  return grade === 'best' || grade === 'fine';
}

/** The more frequent action for a hand. On a tie this returns raise. */
export function bestAnswer(raisePct: number, foldPct: number = 100 - raisePct): OpenAnswer {
  return raisePct >= foldPct ? 'raise' : 'fold';
}

/** How often the solver takes the given action with this hand, 0 to 100. */
export function answerFrequency(
  raisePct: number,
  answer: OpenAnswer,
  foldPct: number = 100 - raisePct,
): number {
  const clamp = (value: number) => Math.min(100, Math.max(0, value));
  return answer === 'raise' ? clamp(raisePct) : clamp(foldPct);
}

/**
 * One sentence giving the raise frequency in plain words and as a number, for example
 * "The solver raises this hand about one time in four (25%)." The words and the
 * number come from explain.ts, so the hand line below it says the same thing.
 */
export function describeRaiseFrequency(raisePct: number): string {
  const lead = 'The solver';
  const words = describeFrequency(raisePct);
  const number = describePercent(raisePct);
  if (words === 'never' || words === 'almost never') {
    return `${lead} ${words} raises this hand (${number}).`;
  }
  return `${lead} raises this hand ${words} (${number}).`;
}

/**
 * How many players still have to act behind the hero (the big blind counts). A seat the
 * format does not have, such as UTG+1 at six seats, is counted at the nine-seat table.
 */
export function playersToAct(seat: Seat, format: TableFormat = '6max'): number {
  const seats = getSeatsForFormat(format);
  const order = seats.includes(seat) ? seats : SEATS_9MAX;
  return order.length - 1 - order.indexOf(seat);
}

// ---------------------------------------------------------------------------
// Seeded randomness
// ---------------------------------------------------------------------------

/**
 * A small seeded generator (mulberry32). The whole state is one 32-bit integer, so a
 * session can store it and stay a plain, serialisable value. No `Math.random` anywhere
 * in this file.
 */
export interface Rng {
  /** Next number in [0, 1). */
  next(): number;
  /** The state to pass to `makeRng` to continue the same sequence. */
  state(): number;
}

export function makeRng(seed: number): Rng {
  let a = seed | 0;
  return {
    next() {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    state: () => a,
  };
}

function randomInt(rng: Rng, minInclusive: number, maxInclusive: number): number {
  return minInclusive + Math.floor(rng.next() * (maxInclusive - minInclusive + 1));
}

function shuffled<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, 0, i);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

export type Suit = 's' | 'h' | 'd' | 'c';
export const SUITS: readonly Suit[] = ['s', 'h', 'd', 'c'];

/** One playing card. `rank` is one of A K Q J T 9 8 7 6 5 4 3 2. */
export interface CardFace {
  rank: string;
  suit: Suit;
}

/**
 * Picks concrete suits for a hand class. Suited hands share one suit; offsuit hands and
 * pairs get two different suits.
 */
export function assignSuits(hand: string, rng: Rng): [CardFace, CardFace] {
  const first = SUITS[randomInt(rng, 0, SUITS.length - 1)];
  let second = first;
  if (!hand.endsWith('s')) {
    const others = SUITS.filter((suit) => suit !== first);
    second = others[randomInt(rng, 0, others.length - 1)];
  }
  return [
    { rank: hand[0], suit: first },
    { rank: hand[1], suit: second },
  ];
}

// ---------------------------------------------------------------------------
// Charts as the drill sees them
// ---------------------------------------------------------------------------

export type { AnyOpeningSeat };

/** The seats the player can practise at a table of this format, in table order. */
export function drillSeats(format: TableFormat = '6max'): readonly AnyOpeningSeat[] {
  return getOpeningSeatsForFormat(format);
}

/** Which seats the player practises: one seat, or every seat of the format mixed together. */
export type SeatChoice = AnyOpeningSeat | 'all';

/** One opening chart reduced to what dealing and grading need. */
export interface DrillChart {
  seat: AnyOpeningSeat;
  /** Table format. Missing reads as '6max'. */
  format?: TableFormat;
  /** Table raise size in big blinds (2, 2.5 or 3). */
  openSizeBb: number;
  /** Text for the raise button, for example "Raise to 3bb". */
  raiseLabel: string;
  /** How often the solver raises each of the 169 hands, 0 to 100 (all-in included). */
  raisePct: Record<string, number>;
  /** The real fold share of each hand. When missing, it is `100 - raisePct`. */
  foldPct?: Record<string, number>;
  /** Hands the chart marks as close decisions (a near-tie between raising and folding). */
  closeHands?: readonly string[];
  /** Raise minus fold in big blinds for each hand, when the chart has values. */
  evGapBb?: Record<string, number | null>;
}

function isOpeningSeat(seat: Seat, format: TableFormat): seat is AnyOpeningSeat {
  return (getOpeningSeatsForFormat(format) as readonly Seat[]).includes(seat);
}

/** Every opening chart in the dataset, as drill charts of the dataset's own format. */
export function drillChartsFromDataset(dataset: PreflopDataset): DrillChart[] {
  const result: DrillChart[] = [];
  for (const chart of dataset.charts) {
    if (chart.situation !== 'open' || chart.format !== dataset.format) continue;
    if (!isOpeningSeat(chart.heroSeat, chart.format)) continue;
    const raisePct: Record<string, number> = {};
    const foldPct: Record<string, number> = {};
    const closeHands: string[] = [];
    const evGapBb: Record<string, number | null> = {};
    for (const [hand, freq] of Object.entries(chart.hands)) {
      raisePct[hand] = raiseFrequency(freq);
      foldPct[hand] = freq.fold;
      if (freq.close === true) closeHands.push(hand);
      if (freq.evGapBb !== undefined) evGapBb[hand] = freq.evGapBb;
    }
    result.push({
      seat: chart.heroSeat,
      format: chart.format,
      openSizeBb: chart.openSizeBb,
      raiseLabel: chart.raiseLabel,
      raisePct,
      foldPct,
      closeHands,
      evGapBb,
    });
  }
  return result;
}

/** The format a chart belongs to; a chart without one is a six-seat chart. */
function formatOf(chart: { format?: TableFormat }): TableFormat {
  return chart.format ?? '6max';
}

/**
 * The charts for one seat (or every seat) at one raise size. Possibly empty. With `format`,
 * only charts of that table format count; without it, every chart passed in is considered.
 */
export function chartsFor(
  charts: readonly DrillChart[],
  seat: SeatChoice,
  openSizeBb: number,
  format?: TableFormat,
): DrillChart[] {
  return charts.filter(
    (chart) =>
      chart.openSizeBb === openSizeBb &&
      (seat === 'all' || chart.seat === seat) &&
      (format === undefined || formatOf(chart) === format),
  );
}

/** Unique within a session: `<seat>@<size>:<hand>`, with a `9max:` prefix at nine-seat tables. */
function cardIdFor(
  chart: Pick<DrillChart, 'seat' | 'openSizeBb' | 'format'>,
  hand: string,
): string {
  const prefix = formatOf(chart) === '9max' ? '9max:' : '';
  return `${prefix}${chart.seat}@${chart.openSizeBb}:${hand}`;
}

// ---------------------------------------------------------------------------
// Dealing
// ---------------------------------------------------------------------------

/** About 20 hands per session, not counting hands asked again after a miss. */
export const SESSION_SIZE = 20;
/** The floor draws from hands at or above / at or below these, and only then from 95 and 5. */
export const TRULY_CLEAR_RAISE = 99.5;
export const TRULY_CLEAR_FOLD = 0.5;
/** Share of a session reserved for clear raises, and again for clear folds (20% each). */
export const CLEAR_FLOOR_SHARE = 0.2;
/** A hand raised strictly between 5% and 95% is "interesting": weight multiplied by this. */
export const INTERESTING_BOOST = 4;
/** A hand next to a hand in a different state (edge of the range): weight multiplied by this. */
export const EDGE_BOOST = 2;
/** A missed hand comes back this many cards later, at least and at most. */
export const REQUEUE_MIN = 3;
export const REQUEUE_MAX = 5;

/** One hand to ask, with everything needed to show and grade it. */
export interface DrillCard {
  /** Unique within a session: `<seat>@<size>:<hand>`, with a `9max:` prefix at nine seats. */
  id: string;
  seat: AnyOpeningSeat;
  format: TableFormat;
  openSizeBb: number;
  raiseLabel: string;
  /** Canonical hand class such as "KTs". */
  hand: string;
  /** Raise share, all-in included. */
  raisePct: number;
  /** Fold share. */
  foldPct: number;
  /** True when the chart marks this hand as a close decision. */
  isClose: boolean;
  /** Raise minus fold in big blinds, or null when the chart has no value for the hand. */
  evGapBb: number | null;
  faces: [CardFace, CardFace];
}

interface Candidate {
  chart: DrillChart;
  hand: string;
  raisePct: number;
  weight: number;
  /** Combination count only, with no boosts. Used to draw the clear-case floor. */
  baseWeight: number;
}

/** True when the solver mixes: raises strictly between 5% and 95% of the time. */
export function isInteresting(raisePct: number): boolean {
  return classifyOpen(raisePct) === 'sometimes';
}

const GRID_SIZE = 13;

/** The up to four hands next to this one in the 13 by 13 chart grid. */
function gridNeighbours(index: number): string[] {
  const row = Math.floor(index / GRID_SIZE);
  const col = index % GRID_SIZE;
  const out: string[] = [];
  if (row > 0) out.push(ALL_CANONICAL_HANDS[index - GRID_SIZE]);
  if (row < GRID_SIZE - 1) out.push(ALL_CANONICAL_HANDS[index + GRID_SIZE]);
  if (col > 0) out.push(ALL_CANONICAL_HANDS[index - 1]);
  if (col < GRID_SIZE - 1) out.push(ALL_CANONICAL_HANDS[index + 1]);
  return out;
}

/**
 * Dealing weight of every hand in a chart. Start from the combination count (6 for a pair,
 * 4 suited, 12 offsuit), so common hand types come up at realistic rates. Then multiply by
 * INTERESTING_BOOST (4) when the raise frequency is strictly between 5 and 95, and by
 * EDGE_BOOST (2) when a neighbour in the 13 by 13 grid is in a different state (always,
 * sometimes, never), which is the edge of the range. The two boosts stack. A chart with no
 * mixed hands simply has no interesting hands to favour, and its edge hands carry the boost.
 */
function chartCandidates(chart: DrillChart): Candidate[] {
  const out: Candidate[] = [];
  ALL_CANONICAL_HANDS.forEach((hand, index) => {
    const raisePct = chart.raisePct[hand];
    if (raisePct === undefined) return;
    const state = classifyOpen(raisePct);
    const onEdge = gridNeighbours(index).some((other) => {
      const otherPct = chart.raisePct[other];
      return otherPct !== undefined && classifyOpen(otherPct) !== state;
    });
    const baseWeight = getComboCount(hand);
    let weight = baseWeight;
    if (state === 'sometimes') weight *= INTERESTING_BOOST;
    if (onEdge) weight *= EDGE_BOOST;
    out.push({ chart, hand, raisePct, weight, baseWeight });
  });
  return out;
}

function pickWeighted(
  candidates: readonly Candidate[],
  rng: Rng,
  weightOf: (candidate: Candidate) => number = (c) => c.weight,
): Candidate {
  const total = candidates.reduce((sum, c) => sum + weightOf(c), 0);
  let point = rng.next() * total;
  for (const candidate of candidates) {
    point -= weightOf(candidate);
    if (point < 0) return candidate;
  }
  return candidates[candidates.length - 1];
}

function cardFrom(
  chart: DrillChart,
  hand: string,
  raisePct: number,
  rng: Rng,
): DrillCard {
  return {
    id: cardIdFor(chart, hand),
    seat: chart.seat,
    format: formatOf(chart),
    openSizeBb: chart.openSizeBb,
    raiseLabel: chart.raiseLabel,
    hand,
    raisePct,
    foldPct: chart.foldPct?.[hand] ?? 100 - raisePct,
    isClose: chart.closeHands?.includes(hand) ?? false,
    evGapBb: chart.evGapBb?.[hand] ?? null,
    faces: assignSuits(hand, rng),
  };
}

/**
 * Picks `size` hands. Rules, in order:
 * 1. A floor of clear cases: 20% of the session (4 of 20) are clear raises (99.5% and up)
 *    and 20% are clear folds (0.5% and under), so a session is never all coin-flips. They
 *    are drawn by combination count only, with no range-edge boost. If a chart has too
 *    few truly clear hands, the floor falls back to always (95% and up) and never (5% and
 *    under), and then to as many as exist.
 * 2. The rest are drawn by weight (see `chartCandidates`), so mixed and edge hands are
 *    over-represented compared with their share of combinations.
 * 3. No hand class appears twice in the deal, even from different seats.
 * 4. With several seats, each slot prefers the next seat from a shuffled, evenly repeated
 *    list, so seats are mixed evenly; a seat with nothing left to give is skipped.
 * The order of the finished deal is shuffled.
 */
function dealPicks(charts: readonly DrillChart[], size: number, rng: Rng): Candidate[] {
  const pools = charts.map(chartCandidates).filter((pool) => pool.length > 0);
  if (pools.length === 0) return [];
  const seatBag = shuffled(
    Array.from({ length: size }, (_, i) => i % pools.length),
    rng,
  );
  const usedHands = new Set<string>();
  const picks: Candidate[] = [];

  /** Tries each filter in turn, across all seats, and takes the first that has a hand left. */
  const draw = (
    filters: readonly ((candidate: Candidate) => boolean)[],
    weightOf?: (candidate: Candidate) => number,
  ): void => {
    const preferred = seatBag[picks.length];
    for (const accept of filters) {
      for (let step = 0; step < pools.length; step++) {
        const pool = pools[(preferred + step) % pools.length];
        const eligible = pool.filter((c) => !usedHands.has(c.hand) && accept(c));
        if (eligible.length === 0) continue;
        const chosen = pickWeighted(eligible, rng, weightOf);
        usedHands.add(chosen.hand);
        picks.push(chosen);
        return;
      }
    }
  };

  const comboWeight = (c: Candidate) => c.baseWeight;
  const floor = Math.floor(size * CLEAR_FLOOR_SHARE);
  for (let i = 0; i < floor; i++) {
    draw(
      [(c) => c.raisePct >= TRULY_CLEAR_RAISE, (c) => classifyOpen(c.raisePct) === 'always'],
      comboWeight,
    );
  }
  for (let i = 0; i < floor; i++) {
    draw(
      [(c) => c.raisePct <= TRULY_CLEAR_FOLD, (c) => classifyOpen(c.raisePct) === 'never'],
      comboWeight,
    );
  }
  while (picks.length < size) {
    const before = picks.length;
    draw([() => true]);
    if (picks.length === before) break;
  }
  return shuffled(picks, rng);
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

/** A card waiting to be asked. `attemptNo` is 2 for a card coming back after a miss. */
export interface QueueItem {
  cardId: string;
  attemptNo: 1 | 2;
}

/** One answer given in a session. */
export interface Attempt {
  card: DrillCard;
  attemptNo: 1 | 2;
  answer: OpenAnswer;
  grade: Grade;
}

/**
 * Plain data, safe to keep in React state. `queue[0]` is the card being asked now.
 * `cards` is the initial deal; a re-asked card is the same card.
 */
export interface Session {
  cards: DrillCard[];
  queue: QueueItem[];
  attempts: Attempt[];
  rngState: number;
}

function startSession(cards: DrillCard[], rng: Rng): Session {
  return {
    cards,
    queue: cards.map((card) => ({ cardId: card.id, attemptNo: 1 })),
    attempts: [],
    rngState: rng.state(),
  };
}

/**
 * Builds a session from the given charts (one seat, or several for "all seats"). Fully
 * determined by the charts, `seed` and `size`.
 */
export function buildSession(
  charts: readonly DrillChart[],
  seed: number,
  size: number = SESSION_SIZE,
): Session {
  const rng = makeRng(seed);
  const cards = dealPicks(charts, size, rng).map((pick) =>
    cardFrom(pick.chart, pick.hand, pick.raisePct, rng),
  );
  return startSession(cards, rng);
}

/** A hand on the review list, identified the same way the progress store does. */
export interface ReviewTarget {
  seat: Seat;
  /** Table format. Missing reads as '6max'. */
  format?: TableFormat;
  openSizeBb: number;
  hand: string;
}

/**
 * Builds a session from review-list hands (most recent first), looking each one up in the
 * current charts. Hands whose chart is not available are skipped. At most `size` hands,
 * shuffled.
 */
export function buildReviewSession(
  targets: readonly ReviewTarget[],
  charts: readonly DrillChart[],
  seed: number,
  size: number = SESSION_SIZE,
): Session {
  const rng = makeRng(seed);
  const seen = new Set<string>();
  const found: DrillCard[] = [];
  for (const target of targets) {
    if (found.length >= size) break;
    const chart = charts.find(
      (c) =>
        c.seat === target.seat &&
        c.openSizeBb === target.openSizeBb &&
        formatOf(c) === formatOf(target),
    );
    const raisePct = chart?.raisePct[target.hand];
    if (!chart || raisePct === undefined) continue;
    const id = cardIdFor(chart, target.hand);
    if (seen.has(id)) continue;
    seen.add(id);
    found.push(cardFrom(chart, target.hand, raisePct, rng));
  }
  return startSession(shuffled(found, rng), rng);
}

/** Grades an answer to a dealt card, against its real raise and fold shares. */
export function gradeCard(card: DrillCard, choice: OpenAnswer): Grade {
  return gradeAnswer(card.raisePct, choice, card.foldPct, card.isClose);
}

/** The card to ask now, or null when the session is finished. */
export function nextCard(session: Session): DrillCard | null {
  const head = session.queue[0];
  return head ? (session.cards.find((card) => card.id === head.cardId) ?? null) : null;
}

/** Whether the card being asked now is a second look at a missed hand. */
export function isRetry(session: Session): boolean {
  return session.queue[0]?.attemptNo === 2;
}

export function isFinished(session: Session): boolean {
  return session.queue.length === 0;
}

/**
 * Records the answer to the card being asked and removes it from the queue. Returns the
 * session unchanged when `cardId` is not the card being asked.
 *
 * Re-queue rule: a first attempt graded `rarely` or `mistake` puts the same card back,
 * REQUEUE_MIN to REQUEUE_MAX cards after the missed one (seeded; if fewer cards remain,
 * at the end). A miss when nothing else is left in the queue is not asked again at all: it
 * goes to the summary as a miss. A card is put back at most once, because only attempt 1 can trigger it, so
 * a session has at most `cards.length` plus the number of misses asks.
 */
export function answer(session: Session, cardId: string, choice: OpenAnswer): Session {
  const head = session.queue[0];
  const card = nextCard(session);
  if (!head || !card || card.id !== cardId) return session;

  const grade = gradeCard(card, choice);
  const attempts = [
    ...session.attempts,
    { card, attemptNo: head.attemptNo, answer: choice, grade },
  ];
  let queue = session.queue.slice(1);
  let rngState = session.rngState;
  // A miss on the last card has nothing to go behind: it is not asked again in this session.
  if (head.attemptNo === 1 && !isCorrect(grade) && queue.length > 0) {
    const rng = makeRng(rngState);
    const offset = randomInt(rng, REQUEUE_MIN, REQUEUE_MAX);
    const index = Math.min(offset - 1, queue.length);
    queue = [...queue.slice(0, index), { cardId, attemptNo: 2 }, ...queue.slice(index)];
    rngState = rng.state();
  }
  return { ...session, queue, attempts, rngState };
}

/** Position for the "7 of 20" indicator. */
export interface SessionStatus {
  /** Hands answered for the first time. */
  done: number;
  /** Hands in the initial deal. */
  total: number;
  /** True when the card being asked is a second look. */
  retry: boolean;
}

export function sessionStatus(session: Session): SessionStatus {
  return {
    done: session.attempts.filter((a) => a.attemptNo === 1).length,
    total: session.cards.length,
    retry: isRetry(session),
  };
}

/** A hand missed on its first attempt, for the end screen. */
export interface MissedHand {
  card: DrillCard;
  answer: OpenAnswer;
  grade: Grade;
  /** The more frequent action. */
  bestAnswer: OpenAnswer;
  /** Grade of the second look, or null if it has not been asked again. */
  retryGrade: Grade | null;
}

export interface SessionSummary {
  /** Hands answered for the first time. */
  firstAttempts: number;
  /** First attempts graded best or fine. */
  correct: number;
  /** Whole percent of first attempts that were right, or null with no answers. */
  accuracyPct: number | null;
  /** Grades of first attempts. */
  counts: GradeCounts;
  missed: MissedHand[];
}

/**
 * Accuracy counts first attempts only: a second look at a missed hand is easier because
 * the answer was just shown, so it would flatter the score. Second looks are shown beside
 * the missed hand instead.
 */
export function summarise(session: Session): SessionSummary {
  const counts = emptyGradeCounts();
  const missed: MissedHand[] = [];
  const first = session.attempts.filter((a) => a.attemptNo === 1);
  for (const attempt of first) {
    counts[attempt.grade] += 1;
    if (isCorrect(attempt.grade)) continue;
    const retry = session.attempts.find(
      (a) => a.attemptNo === 2 && a.card.id === attempt.card.id,
    );
    missed.push({
      card: attempt.card,
      answer: attempt.answer,
      grade: attempt.grade,
      bestAnswer: bestAnswer(attempt.card.raisePct, attempt.card.foldPct),
      retryGrade: retry?.grade ?? null,
    });
  }
  const correct = counts.best + counts.fine;
  return {
    firstAttempts: first.length,
    correct,
    accuracyPct: first.length === 0 ? null : Math.round((correct / first.length) * 100),
    counts,
    missed,
  };
}
