import type { LessonQuestion } from '@schema/lesson.types';
import type { TableFormat } from '@schema/preflop.types';

/**
 * One run through a lesson: the steps, then the questions, then done. A plain value changed by
 * pure functions, so the pass rule can be tested without a screen.
 *
 * Pass rule: every planned question is answered right once. A wrong answer sends the question
 * to the back of the queue; its mark stays "bad" until it is answered right. The planned count
 * never changes, so the step bar always shows the same number of question segments. A question
 * whose chart is not ready can be skipped; it is marked "skipped" and the run then ends read,
 * not passed.
 */

export type RunPhase = 'steps' | 'questions' | 'done';
export type QuestionMark = 'todo' | 'ok' | 'bad' | 'skipped';

export interface RunState {
  phase: RunPhase;
  /** Index of the current step while `phase` is `steps`. */
  step: number;
  stepCount: number;
  /** One mark per planned question, in planned order. */
  marks: readonly QuestionMark[];
  /** Planned indexes still to ask. The first is the current question. */
  queue: readonly number[];
  /** True once the current question has been answered and "Next" is waiting. */
  answered: boolean;
}

export function startRun(stepCount: number, questionCount: number): RunState {
  return {
    phase: 'steps',
    step: 0,
    stepCount,
    marks: Array.from({ length: questionCount }, () => 'todo'),
    queue: Array.from({ length: questionCount }, (_, index) => index),
    answered: false,
  };
}

/** Where a run goes when the steps are over: the questions, or straight to done if there are none to ask. */
function afterSteps(state: RunState): RunState {
  return { ...state, phase: state.queue.length > 0 ? 'questions' : 'done' };
}

export function nextStep(state: RunState): RunState {
  if (state.phase !== 'steps') return state;
  return state.step + 1 < state.stepCount ? { ...state, step: state.step + 1 } : afterSteps(state);
}

/** "I know this: take the questions". */
export function skipToQuestions(state: RunState): RunState {
  return state.phase === 'steps' ? afterSteps(state) : state;
}

export function currentQuestion(state: RunState): number | undefined {
  return state.phase === 'questions' ? state.queue[0] : undefined;
}

/** Records the answer to the current question. Answering twice changes nothing. */
export function answerQuestion(state: RunState, correct: boolean): RunState {
  const current = currentQuestion(state);
  if (current === undefined || state.answered) return state;
  const marks = state.marks.map((mark, index) => (index === current ? (correct ? 'ok' : 'bad') : mark));
  return { ...state, marks, answered: true };
}

/** Moves on after an answer. A question answered wrong goes to the back; the last right answer ends the run. */
export function nextQuestion(state: RunState): RunState {
  const current = currentQuestion(state);
  if (current === undefined || !state.answered) return state;
  const rest = state.queue.slice(1);
  const queue = state.marks[current] === 'bad' ? [...rest, current] : rest;
  return { ...state, queue, answered: false, phase: queue.length === 0 ? 'done' : 'questions' };
}

/**
 * Skips the current question without an answer, because its chart is not ready, and moves on.
 * A skipped question does not come back, and the run can no longer pass.
 */
export function skipQuestion(state: RunState): RunState {
  const current = currentQuestion(state);
  if (current === undefined || state.answered) return state;
  const marks = state.marks.map((mark, index) => (index === current ? 'skipped' : mark));
  const queue = state.queue.slice(1);
  return { ...state, marks, queue, phase: queue.length === 0 ? 'done' : 'questions' };
}

/** Whether the next press of "Next question" ends the lesson. */
export function isLastAnswer(state: RunState): boolean {
  const current = currentQuestion(state);
  return current !== undefined && state.answered && state.queue.length === 1 && state.marks[current] === 'ok';
}

/** True when the run ended by answering every planned question right. */
export function hasPassed(state: RunState): boolean {
  return state.phase === 'done' && state.marks.length > 0 && state.marks.every((mark) => mark === 'ok');
}

/**
 * How a finished run ended: `passed`, `read` when there were no questions to ask, or `skipped`
 * when a question was skipped because its chart is not ready. Only `passed` is stored. Null
 * while the run is not done.
 */
export type RunOutcome = 'passed' | 'read' | 'skipped';

export function runOutcome(state: RunState): RunOutcome | null {
  if (state.phase !== 'done') return null;
  if (hasPassed(state)) return 'passed';
  return state.marks.includes('skipped') ? 'skipped' : 'read';
}

// ---------------------------------------------------------------------------
// Drawing the questions
// ---------------------------------------------------------------------------

export interface DrawOptions {
  format: TableFormat;
  /** Whether the screen can show this kind. A question it cannot show is never drawn. */
  canShow: (question: LessonQuestion) => boolean;
  /** A number in [0, 1). Replaceable so the draw can be tested. */
  random?: () => number;
}

function isAskedAt(question: LessonQuestion, format: TableFormat): boolean {
  return question.formats === undefined || question.formats.includes(format);
}

/** Fisher-Yates on a copy. */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * `count` questions from the pool, in random order, skipping those that do not fit the player's
 * table size or that the screen cannot show. Fewer come back when the pool runs short.
 */
export function drawQuestions(
  pool: readonly LessonQuestion[],
  count: number,
  { format, canShow, random = Math.random }: DrawOptions,
): LessonQuestion[] {
  const eligible = pool.filter((question) => isAskedAt(question, format) && canShow(question));
  return shuffled(eligible, random).slice(0, count);
}
