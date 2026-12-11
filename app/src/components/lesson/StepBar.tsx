import { currentQuestion, type RunState } from '../../lib/lesson-run';

/** Spoken name of where the player is: the step, the planned question number, or done. */
export function stepBarLabel(state: RunState): string {
  const question = currentQuestion(state);
  if (state.phase === 'steps') return `Step ${state.step + 1} of ${state.stepCount}`;
  if (question !== undefined) return `Question ${question + 1} of ${state.marks.length}`;
  return 'Lesson done';
}

type SegmentTone = 'done' | 'now' | 'bad' | undefined;

function stepTone(state: RunState, index: number): SegmentTone {
  if (state.phase !== 'steps' || index < state.step) return 'done';
  return index === state.step ? 'now' : undefined;
}

function questionTone(state: RunState, index: number): SegmentTone {
  const mark = state.marks[index];
  if (mark === 'ok') return 'done';
  if (mark === 'bad') return 'bad';
  return currentQuestion(state) === index && !state.answered ? 'now' : undefined;
}

/**
 * One segment per step, then a gap, then one smaller segment per planned question. A question
 * answered wrong stays red until it comes back and is answered right. A skipped question stays
 * unfilled. The bar is one picture
 * with a spoken label; the text beside it says the same in words.
 */
export function StepBar({ state }: { state: RunState }) {
  return (
    <div className="lesson-bar" role="img" aria-label={stepBarLabel(state)}>
      {Array.from({ length: state.stepCount }, (_, index) => (
        <i key={`step-${index}`} data-tone={stepTone(state, index)} />
      ))}
      {state.marks.map((_, index) => (
        <i key={`question-${index}`} data-kind="question" data-gap={index === 0 || undefined} data-tone={questionTone(state, index)} />
      ))}
    </div>
  );
}
