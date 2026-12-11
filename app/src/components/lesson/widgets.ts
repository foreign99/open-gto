import type { LessonQuestion, LessonStep, QuestionKind, StepKind } from '@schema/lesson.types';
import type { ComponentType } from 'react';
import { ChoiceQuestionWidget, ChoiceStepWidget } from './ChoiceWidgets';
import { GridFindQuestionWidget, GridFindStepWidget, GridReadQuestionWidget, GridReadStepWidget } from './GridWidgets';
import { TableOrderStepWidget, TableTapQuestionWidget, TableTapStepWidget } from './TableWidgets';
import { TextStepWidget } from './TextStepWidget';
import type { QuestionWidgetProps, StepWidgetProps } from './widget-types';

/**
 * The registry of step and question widgets: the one place a kind is plugged into the lesson
 * screen. To add a kind (for example `table-tap`):
 *   1. write a component that takes `StepWidgetProps<TableTapStep>` (and one that takes
 *      `QuestionWidgetProps<TableTapQuestion>` if the kind is also a question),
 *   2. add it to the right object below,
 *   3. add the kind to READY_STEP_KINDS / READY_QUESTION_KINDS in schema/lesson.types.ts,
 *      which lets a production build accept lessons that use it.
 * A unit test fails while the registry and those two lists disagree.
 */

type StepOf<K extends StepKind> = Extract<LessonStep, { kind: K }>;
type QuestionOf<K extends QuestionKind> = Extract<LessonQuestion, { kind: K }>;

type StepWidgets = { [K in StepKind]?: ComponentType<StepWidgetProps<StepOf<K>>> };
type QuestionWidgets = { [K in QuestionKind]?: ComponentType<QuestionWidgetProps<QuestionOf<K>>> };

export const STEP_WIDGETS: StepWidgets = {
  text: TextStepWidget,
  choice: ChoiceStepWidget,
  'table-tap': TableTapStepWidget,
  'table-order': TableOrderStepWidget,
  'grid-find': GridFindStepWidget,
  'grid-read': GridReadStepWidget,
};

export const QUESTION_WIDGETS: QuestionWidgets = {
  choice: ChoiceQuestionWidget,
  'table-tap': TableTapQuestionWidget,
  'grid-find': GridFindQuestionWidget,
  'grid-read': GridReadQuestionWidget,
};

/** The widget for a step, or undefined when its kind has none yet. */
export function stepWidgetFor(step: LessonStep): ComponentType<StepWidgetProps> | undefined {
  return STEP_WIDGETS[step.kind] as ComponentType<StepWidgetProps> | undefined;
}

export function questionWidgetFor(question: LessonQuestion): ComponentType<QuestionWidgetProps> | undefined {
  return QUESTION_WIDGETS[question.kind] as ComponentType<QuestionWidgetProps> | undefined;
}

export function canShowQuestion(question: LessonQuestion): boolean {
  return questionWidgetFor(question) !== undefined;
}
