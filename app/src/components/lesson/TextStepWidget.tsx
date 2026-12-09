import type { LessonGrid, TextStep } from '@schema/lesson.types';
import { TextGridStage } from './GridWidgets';
import { LookTable } from './TableWidgets';
import type { StepWidgetProps } from './widget-types';

/** A `text` step: the screen draws its words. A table or a grid it carries is shown here. */
export function TextStepWidget({ step, format }: StepWidgetProps<TextStep>) {
  if (step.table) return <LookTable table={step.table} format={format} />;
  if (step.grid) return <TextGridStage step={step as TextStep & { grid: LessonGrid }} format={format} />;
  return null;
}
