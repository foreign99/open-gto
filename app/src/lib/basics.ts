import type { Lesson } from '@schema/lesson.types';
import { getLessonLibrary } from './lesson-library';

/** Lesson ids in ladder order: the lessons that exist, not the ones still to be written. */
export function ladderIds(): readonly string[] {
  return getLessonLibrary().ladder;
}

/** Whether `id` names a lesson that exists. */
export function isLessonId(id: string): boolean {
  return getLessonLibrary().lessons.has(id);
}

export function getLesson(id: string): Lesson | undefined {
  return getLessonLibrary().lessons.get(id);
}
