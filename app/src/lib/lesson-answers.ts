import type { ChoiceAnswer } from '@schema/lesson.types';
import type { TableFormat } from '@schema/preflop.types';
import { playersToAct } from './drill';

/**
 * Index of the right option of a `choice`, or -1 when there is none. A fixed `key` is used as
 * written. A `playersToAct` rule is computed from the table model, so the answer can never
 * disagree with it: the right option is the one whose text is that number.
 */
export function correctOptionIndex(
  options: readonly string[],
  answer: ChoiceAnswer,
  format: TableFormat,
): number {
  if ('key' in answer) return answer.key >= 0 && answer.key < options.length ? answer.key : -1;
  return options.indexOf(String(playersToAct(answer.seat, format)));
}
