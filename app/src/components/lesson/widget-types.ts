import type { LessonQuestion, LessonStep } from '@schema/lesson.types';
import type { TableFormat } from '@schema/preflop.types';

/** One line under the instruction. `bad` says what went wrong; `note` is a second, quieter line. */
export interface Feedback {
  tone: 'ok' | 'bad';
  text: string;
  note?: string;
}

/**
 * What the lesson screen gives a step widget. The screen draws the step number, heading, text
 * and instruction and the Continue button; the widget draws the thing to do and, if it has
 * one, a stage (a table or a grid), using `StepControls` and `StepStage`.
 */
export interface StepWidgetProps<S extends LessonStep = LessonStep> {
  step: S;
  /** The table size the player uses. */
  format: TableFormat;
  /** Shows a line under the instruction. It is announced by the shared polite live region. */
  onFeedback: (feedback: Feedback) => void;
  /** The player did the step right. Continue unlocks. Steps with nothing to do never call it. */
  onSolved: () => void;
}

/**
 * What the lesson screen gives a question widget. The screen draws "Question N of M" and the
 * question text, and the feedback and Next button after an answer. The widget takes one answer
 * and reports it; it then shows its own right and wrong marks and ignores further input. The
 * screen gives each asking a new `key`, so a question that comes back starts clean.
 */
export interface QuestionWidgetProps<Q extends LessonQuestion = LessonQuestion> {
  question: Q;
  format: TableFormat;
  /** Called once, with whether the answer was right. */
  onAnswer: (correct: boolean) => void;
  /** Skips the question without an answer when its chart is not ready. The lesson is then read, not passed. */
  onSkip: () => void;
}
