/**
 * Practice questions for the facing-a-raise charts: "You are on the button. The cutoff raised
 * to 2.5 big blinds. What do you do?" and "You raised to 2.5 big blinds from the cutoff. The
 * button re-raised to 7.5 big blinds. What do you do?".
 *
 * Grading follows the opening drill's rule (`gradeFrequency` in drill.ts): an answer is right
 * (best or fine) when the solve plays it at least 25% of the time, or when the hand is a close
 * decision and the answer is one of the near-equal actions (its value within 0.05 big blinds of
 * the best). With up to four actions, "close" covers the actions inside the gap, not every
 * button: an all-in worth three big blinds less is still wrong on a close hand.
 *
 * Facing an open, the review found the call versus three-bet split near-tied for many hands, so
 * two extra rules apply there. Call and three-bet are both right when the solve plays each at
 * least 25% of the time, or when the hand is close and its best action is call or three-bet;
 * the result then carries both shares (`callRaiseSplit`). A fold is wrong when the solve
 * continues with the hand at least 75% of the time, even on a close hand.
 *
 * Hands outside the hero's range at the decision (weight under 0.05) are never asked. Charts
 * come from a `VsRaiseLibrary`, which holds ready charts only, so a chart that is not ready is
 * never dealt.
 */
import type { Seat, TableFormat } from '@schema/preflop.types';
import type { VsRaiseAction, VsRaiseChart, VsRaiseSituation } from '@schema/vs-raise.types';
import {
  assignSuits,
  gradeFrequency,
  INTERESTING_BOOST,
  isCorrect,
  makeRng,
  REQUEUE_MAX,
  REQUEUE_MIN,
  SESSION_SIZE,
  type CardFace,
  type Grade,
  type GradeCounts,
  emptyGradeCounts,
  type Rng,
} from './drill';
import { getVsRaiseCell, isWithinCloseGap, type VsRaiseCellView } from './vs-raise';
import { actionLabel, describeShares, vsRaisePrompt } from './vs-raise-labels';

/** One answer button. */
export interface VsRaiseOption {
  action: VsRaiseAction;
  /** From the chart: "Fold", "Call 2.5bb", "Three-bet to 7.5bb", "All-in 100bb". */
  label: string;
}

/** One hand to ask in a facing-a-raise spot, with everything needed to show and grade it. */
export interface VsRaiseQuestion {
  /** `vr:<chart id>:<hand>`. Unique across charts, seats, villains and situations. */
  id: string;
  chartId: string;
  situation: VsRaiseSituation;
  format: TableFormat;
  heroSeat: Seat;
  villainSeat: Seat;
  hand: string;
  faces: [CardFace, CardFace];
  /** "You are on the button. The cutoff raised to 2.5 big blinds. What do you do?" */
  prompt: string;
  /** Amounts at the decision, in big blinds. */
  facingToBb: number;
  toCallBb: number;
  potBb: number;
  /** Every action the chart offers, in order. */
  options: VsRaiseOption[];
  /** The solve's share of each offered action, 0 to 100. */
  shares: Partial<Record<VsRaiseAction, number>>;
  /** Value of each action in big blinds from the decision on. */
  ev: Partial<Record<VsRaiseAction, number>>;
  gapBb: number;
  isClose: boolean;
  best: VsRaiseAction;
  mostFrequent: VsRaiseAction;
  /** How often the hero holds this hand here, 0.05 to 1. */
  weight: number;
}

/** The result of one answer. */
export interface VsRaiseResult {
  grade: Grade;
  correct: boolean;
  /** How often the solve takes the chosen action, 0 to 100. */
  chosenPct: number;
  /** True when the answer was counted right because the hand is close (or, facing an open, a near-tied call and three-bet). */
  rightBecauseClose: boolean;
  /** Facing an open, when call and three-bet are both right: the solve's share of each, to show together. */
  callRaiseSplit: { call: number; raise: number } | null;
  /** The solve's shares, to show after any answer. */
  shares: Partial<Record<VsRaiseAction, number>>;
  /** "The solve calls 60% and three-bets 40% of the time with this hand." */
  sharesText: string;
  mostFrequent: VsRaiseAction;
}

/** The question for one hand of a chart, or null when the hand is not in the hero's range there. */
export function questionFor(chart: VsRaiseChart, hand: string, rng: Rng = makeRng(0)): VsRaiseQuestion | null {
  const cell = getVsRaiseCell(chart, hand);
  if (!cell || !isAskable(cell)) return null;
  return {
    id: `vr:${chart.id}:${hand}`,
    chartId: chart.id,
    situation: chart.situation,
    format: chart.format,
    heroSeat: chart.heroSeat,
    villainSeat: chart.villainSeat,
    hand,
    faces: assignSuits(hand, rng),
    prompt: vsRaisePrompt(chart),
    facingToBb: chart.sizes.facingToBb,
    toCallBb: chart.sizes.toCallBb,
    potBb: chart.sizes.potBb,
    options: chart.actions.map((action) => ({ action, label: actionLabel(chart, action) })),
    shares: cell.shares ?? {},
    ev: cell.ev ?? {},
    gapBb: cell.gapBb ?? 0,
    isClose: cell.isClose,
    best: cell.best as VsRaiseAction,
    mostFrequent: cell.mostFrequent as VsRaiseAction,
    weight: cell.weight,
  };
}

/** A hand can be asked when it is in the hero's range and the solve stored its play. */
export function isAskable(cell: VsRaiseCellView): boolean {
  return cell.inRange && cell.shares !== null && cell.best !== null;
}

/** Grades an answer. See the file comment for the rule. */
export function gradeVsRaise(
  question: Pick<VsRaiseQuestion, 'shares' | 'ev' | 'best' | 'isClose' | 'mostFrequent' | 'situation' | 'options'>,
  action: VsRaiseAction,
): VsRaiseResult {
  const chosenPct = question.shares[action] ?? 0;
  const split = callRaiseSplitOf(question);
  const nearBest = (question.isClose && isWithinCloseGap(question, action)) || (split !== null && isContinue(action));
  const foldsAStrongContinue = question.situation === 'facing-open' && action === 'fold' && continuePct(question) >= 75;
  // With three or four actions the most frequent can be under 50%; it is still the "Best" answer.
  const grade = action === question.mostFrequent ? 'best' : gradeFrequency(chosenPct, nearBest && !foldsAStrongContinue);
  const actions = question.options.map((option) => option.action);
  return {
    grade,
    correct: isCorrect(grade),
    chosenPct,
    rightBecauseClose: nearBest && !foldsAStrongContinue && chosenPct < 25,
    callRaiseSplit: split,
    shares: question.shares,
    sharesText: describeShares({ actions, situation: question.situation }, question.shares),
    mostFrequent: question.mostFrequent,
  };
}

type GradedQuestion = Pick<VsRaiseQuestion, 'shares' | 'best' | 'isClose' | 'situation'>;

function isContinue(action: VsRaiseAction): boolean {
  return action === 'call' || action === 'raise';
}

/** How often the solve plays on (anything but fold), 0 to 100. */
function continuePct(question: Pick<VsRaiseQuestion, 'shares'>): number {
  return 100 - (question.shares.fold ?? 0);
}

/** Facing an open: the call and three-bet shares when both count as right, else null. */
export function callRaiseSplitOf(question: GradedQuestion): { call: number; raise: number } | null {
  if (question.situation !== 'facing-open') return null;
  const call = question.shares.call ?? 0;
  const raise = question.shares.raise ?? 0;
  const bothPlayed = call >= 25 && raise >= 25;
  const closeContinue = question.isClose && isContinue(question.best);
  return bothPlayed || closeContinue ? { call, raise } : null;
}

// ---------------------------------------------------------------------------
// Dealing
// ---------------------------------------------------------------------------

/** Mixed: the solve's most frequent action is under 95%. */
function isMixed(cell: VsRaiseCellView): boolean {
  const shares = Object.values(cell.shares ?? {});
  return Math.max(...shares) < 95;
}

interface Candidate {
  chart: VsRaiseChart;
  hand: string;
  weight: number;
}

/**
 * Every askable hand of a chart with its dealing weight: combos times the hero's weight, so a
 * hand comes up about as often as it reaches the spot, times INTERESTING_BOOST for a mixed hand.
 */
export function dealingPool(chart: VsRaiseChart): Candidate[] {
  return Object.keys(chart.hands).flatMap((hand) => {
    const cell = getVsRaiseCell(chart, hand);
    if (!cell || !isAskable(cell)) return [];
    const weight = cell.combos * cell.weight * (isMixed(cell) ? INTERESTING_BOOST : 1);
    return [{ chart, hand, weight }];
  });
}

function pickWeighted(pool: readonly Candidate[], rng: Rng): Candidate {
  const total = pool.reduce((sum, c) => sum + c.weight, 0);
  let point = rng.next() * total;
  for (const candidate of pool) {
    point -= candidate.weight;
    if (point < 0) return candidate;
  }
  return pool[pool.length - 1];
}

function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Up to `size` hands, charts taken in turn, no hand class twice. */
function deal(charts: readonly VsRaiseChart[], size: number, rng: Rng): Candidate[] {
  const pools = charts.map(dealingPool).filter((pool) => pool.length > 0);
  const used = new Set<string>();
  const picks: Candidate[] = [];
  for (let turn = 0; picks.length < size && turn < size * Math.max(1, pools.length); turn++) {
    const pool = pools[turn % pools.length]?.filter((c) => !used.has(c.hand)) ?? [];
    if (pool.length === 0) continue;
    const pick = pickWeighted(pool, rng);
    used.add(pick.hand);
    picks.push(pick);
  }
  return shuffle(picks, rng);
}

// ---------------------------------------------------------------------------
// Session
// ---------------------------------------------------------------------------

export interface VsRaiseQueueItem {
  questionId: string;
  attemptNo: 1 | 2;
}

export interface VsRaiseAttempt {
  question: VsRaiseQuestion;
  attemptNo: 1 | 2;
  answer: VsRaiseAction;
  result: VsRaiseResult;
}

/** Plain data, safe to keep in React state. `queue[0]` is the question being asked. */
export interface VsRaiseSession {
  questions: VsRaiseQuestion[];
  queue: VsRaiseQueueItem[];
  attempts: VsRaiseAttempt[];
  rngState: number;
}

/** A session over the given charts (from a library, so ready only). Fully set by charts, seed and size. */
export function buildVsRaiseSession(charts: readonly VsRaiseChart[], seed: number, size: number = SESSION_SIZE): VsRaiseSession {
  const rng = makeRng(seed);
  const questions = deal(charts, size, rng).flatMap((pick) => questionFor(pick.chart, pick.hand, rng) ?? []);
  return {
    questions,
    queue: questions.map((q) => ({ questionId: q.id, attemptNo: 1 })),
    attempts: [],
    rngState: rng.state(),
  };
}

/** The question to ask now, or null when the session is finished. */
export function currentQuestion(session: VsRaiseSession): VsRaiseQuestion | null {
  const head = session.queue[0];
  return head ? (session.questions.find((q) => q.id === head.questionId) ?? null) : null;
}

/**
 * Records the answer to the question being asked. A wrong first attempt comes back REQUEUE_MIN
 * to REQUEUE_MAX questions later, once, as in the opening drill. Returns the session unchanged
 * when `questionId` is not the question being asked.
 */
export function answerVsRaise(session: VsRaiseSession, questionId: string, choice: VsRaiseAction): VsRaiseSession {
  const head = session.queue[0];
  const question = currentQuestion(session);
  if (!head || !question || question.id !== questionId) return session;
  const result = gradeVsRaise(question, choice);
  const attempts = [...session.attempts, { question, attemptNo: head.attemptNo, answer: choice, result }];
  let queue = session.queue.slice(1);
  let rngState = session.rngState;
  if (head.attemptNo === 1 && !result.correct && queue.length > 0) {
    const rng = makeRng(rngState);
    const offset = REQUEUE_MIN + Math.floor(rng.next() * (REQUEUE_MAX - REQUEUE_MIN + 1));
    const index = Math.min(offset - 1, queue.length);
    queue = [...queue.slice(0, index), { questionId, attemptNo: 2 }, ...queue.slice(index)];
    rngState = rng.state();
  }
  return { ...session, queue, attempts, rngState };
}

export interface VsRaiseSummary {
  firstAttempts: number;
  correct: number;
  accuracyPct: number | null;
  counts: GradeCounts;
  missed: VsRaiseAttempt[];
}

/** Accuracy over first attempts only, as in the opening drill. */
export function summariseVsRaise(session: VsRaiseSession): VsRaiseSummary {
  const counts = emptyGradeCounts();
  const first = session.attempts.filter((a) => a.attemptNo === 1);
  for (const attempt of first) counts[attempt.result.grade] += 1;
  const correct = counts.best + counts.fine;
  return {
    firstAttempts: first.length,
    correct,
    accuracyPct: first.length === 0 ? null : Math.round((correct / first.length) * 100),
    counts,
    missed: first.filter((a) => !a.result.correct),
  };
}
