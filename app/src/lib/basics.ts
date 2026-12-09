import index from '../content/basics/index.json';

/** Lesson ids in ladder order, from `content/basics/index.json`. */
export const LADDER: readonly string[] = index.lessons;

/** Whether `id` names a lesson that exists. */
export function isLessonId(id: string): boolean {
  return LADDER.includes(id);
}
