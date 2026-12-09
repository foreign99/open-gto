import type { Lesson } from '@schema/lesson.types';
import shippedIndex from '../content/basics/index.json';

/**
 * The lessons the app can open: the ladder order and each lesson's content. Players only ever
 * get the shipped library. Tests, and development builds that ask for it, swap in another one
 * with `setLessonLibrary`; nothing in a production build calls it (see `dev/fixtures.ts`).
 */
export interface LessonLibrary {
  /** Lesson ids in ladder order. Every id has an entry in `lessons`. */
  ladder: readonly string[];
  lessons: ReadonlyMap<string, Lesson>;
}

/** Builds a library from a lesson list, in that order. */
export function libraryOf(lessons: readonly Lesson[]): LessonLibrary {
  return { ladder: lessons.map((lesson) => lesson.id), lessons: new Map(lessons.map((lesson) => [lesson.id, lesson])) };
}

function shippedLibrary(): LessonLibrary {
  const files = import.meta.glob<Lesson>('../content/basics/*.json', { eager: true, import: 'default' });
  const byId = new Map<string, Lesson>();
  for (const [path, lesson] of Object.entries(files)) {
    const id = /([^/]+)\.json$/.exec(path)?.[1];
    if (id && id !== 'index') byId.set(id, lesson);
  }
  const ladder = shippedIndex.lessons.filter((id) => byId.has(id));
  return { ladder, lessons: new Map(ladder.map((id) => [id, byId.get(id) as Lesson])) };
}

const SHIPPED = shippedLibrary();
let active: LessonLibrary = SHIPPED;

export function getLessonLibrary(): LessonLibrary {
  return active;
}

export function setLessonLibrary(library: LessonLibrary): void {
  active = library;
}

export function resetLessonLibrary(): void {
  active = SHIPPED;
}
