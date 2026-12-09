import type { ChoiceQuestion, ChoiceStep } from '@schema/lesson.types';
import { useCallback, useMemo, useState } from 'react';
import { correctOptionIndex } from '../../lib/lesson-answers';
import { ChoiceOptions, type OptionMark } from './ChoiceOptions';
import { StepControls } from './slots';
import { LookTable } from './TableWidgets';
import type { QuestionWidgetProps, StepWidgetProps } from './widget-types';

/** A `choice` step: wrong tries are crossed out and the player tries again until it is right. */
export function ChoiceStepWidget({ step, format, onFeedback, onSolved }: StepWidgetProps<ChoiceStep>) {
  const right = useMemo(() => correctOptionIndex(step.options, step.answer, format), [step, format]);
  const [wrong, setWrong] = useState<readonly number[]>([]);
  const [solved, setSolved] = useState(false);

  const choose = useCallback(
    (index: number) => {
      if (index === right) {
        setSolved(true);
        onFeedback({ tone: 'ok', text: step.onRight });
        onSolved();
        return;
      }
      setWrong((tries) => (tries.includes(index) ? tries : [...tries, index]));
      onFeedback({ tone: 'bad', text: 'Not that one. Try again.' });
    },
    [right, step.onRight, onFeedback, onSolved],
  );

  const marks = new Map<number, OptionMark>(wrong.map((index) => [index, 'wrong']));
  if (solved) marks.set(right, 'right');
  return (
    <>
      <StepControls>
        <ChoiceOptions options={step.options} marks={marks} locked={solved} onChoose={choose} />
      </StepControls>
      {step.table && <LookTable table={step.table} format={format} />}
    </>
  );
}

/** A `choice` question: one answer, then the right option and a wrong choice are marked. */
export function ChoiceQuestionWidget({ question, format, onAnswer }: QuestionWidgetProps<ChoiceQuestion>) {
  const right = useMemo(() => correctOptionIndex(question.options, question.answer, format), [question, format]);
  const [chosen, setChosen] = useState<number | null>(null);

  const choose = useCallback(
    (index: number) => {
      if (chosen !== null) return;
      setChosen(index);
      onAnswer(index === right);
    },
    [chosen, right, onAnswer],
  );

  const marks = new Map<number, OptionMark>();
  if (chosen !== null) {
    marks.set(right, 'right');
    if (chosen !== right) marks.set(chosen, 'wrong');
  }
  return (
    <>
      <StepControls>
        <ChoiceOptions options={question.options} marks={marks} locked={chosen !== null} onChoose={choose} />
      </StepControls>
      {question.table && <LookTable table={question.table} format={format} />}
    </>
  );
}
