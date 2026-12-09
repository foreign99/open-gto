import type { Lesson, LessonQuestion } from '@schema/lesson.types';
import type { TableFormat } from '@schema/preflop.types';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  answerQuestion,
  currentQuestion,
  drawQuestions,
  hasPassed,
  nextQuestion,
  nextStep,
  skipQuestion,
  skipToQuestions,
  startRun,
  type RunState,
} from '../../lib/lesson-run';
import { canShowQuestion } from './widgets';
import type { Feedback } from './widget-types';

export interface LessonRunApi {
  run: RunState;
  questions: readonly LessonQuestion[];
  /** The line under the instruction, or null. */
  feedback: Feedback | null;
  setFeedback: (feedback: Feedback | null) => void;
  /** True once the current step's task is done (or it has none). */
  solved: boolean;
  markSolved: () => void;
  /** Changes with every move, so a widget can be remounted clean. */
  turn: number;
  /** The heading that takes focus when the player moves to a new step, question or the done screen. */
  headingRef: RefObject<HTMLHeadingElement | null>;
  continueStep: () => void;
  skipSteps: () => void;
  answer: (correct: boolean) => void;
  /** Skips the current question because its chart is not ready. The run then cannot pass. */
  skip: () => void;
  next: () => void;
}

function feedbackFor(question: LessonQuestion, correct: boolean): Feedback {
  if (correct) return { tone: 'ok', text: question.why };
  return { tone: 'bad', text: `Not quite. ${question.why}`, note: 'This one will come back at the end.' };
}

/**
 * The state of one run through a lesson, and the moves between its parts. Every move to a new
 * step, question or the done screen puts focus on that part's heading, so a keyboard or screen
 * reader user lands on the new content. An answer does not move focus: its result goes to the
 * polite live region and the player presses Next when ready.
 */
export function useLessonRun(lesson: Lesson, format: TableFormat, onPassed: () => void): LessonRunApi {
  const [questions] = useState(() =>
    drawQuestions(lesson.questions.pool, lesson.questions.ask, { format, canShow: canShowQuestion }),
  );
  const [run, setRun] = useState(() => startRun(lesson.steps.length, questions.length));
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [solved, setSolved] = useState(false);
  const [turn, setTurn] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Not on the first render: the shell has already placed focus for the new page.
  useEffect(() => {
    if (turn > 0) headingRef.current?.focus();
  }, [turn]);

  const moveTo = (state: RunState) => {
    setRun(state);
    setFeedback(null);
    setSolved(false);
    setTurn((value) => value + 1);
    if (hasPassed(state)) onPassed();
  };

  const answer = useCallback(
    (correct: boolean) => {
      const index = currentQuestion(run);
      if (index === undefined) return;
      setRun(answerQuestion(run, correct));
      setFeedback(feedbackFor(questions[index], correct));
    },
    [run, questions],
  );

  return {
    run,
    questions,
    feedback,
    setFeedback,
    solved,
    markSolved: () => setSolved(true),
    turn,
    headingRef,
    continueStep: () => moveTo(nextStep(run)),
    skipSteps: () => moveTo(skipToQuestions(run)),
    answer,
    skip: () => moveTo(skipQuestion(run)),
    next: () => moveTo(nextQuestion(run)),
  };
}
