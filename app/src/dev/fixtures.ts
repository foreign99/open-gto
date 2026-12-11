import type { Lesson } from '@schema/lesson.types';
import { libraryOf, setLessonLibrary } from '../lib/lesson-library';
import { readItem } from '../lib/safe-storage';
import chartShape from '../../tests/fixtures/basics/chart-shape.json';
import fixtureLesson from '../../tests/fixtures/basics/fixture-lesson.json';
import seatsShape from '../../tests/fixtures/basics/seats-shape.json';
import textChoiceLesson from '../../tests/fixtures/basics/text-choice-lesson.json';

/**
 * Test lessons for the browser tests, in development builds only. `main.tsx` imports this file
 * behind `import.meta.env.DEV`, so a production build never contains it or the fixtures (a test
 * checks the bundle). A page opts in by setting this sessionStorage key before it loads; a
 * player cannot, because the code is not shipped.
 *
 * - `lesson`: the text and choice lesson, the all-kinds fixture lesson, and two lessons shaped like
 *   release 1 lessons 1 and 2 (every step and question shape they need).
 * - `two`: two lessons with the ids and titles of the release 1 lessons, for the basics home.
 */
export const DEV_FIXTURES_KEY = 'opengto.dev.fixtures';

const TEXT_CHOICE = textChoiceLesson as unknown as Lesson;
const ALL_KINDS = fixtureLesson as unknown as Lesson;
const SEATS_SHAPE = seatsShape as unknown as Lesson;
const CHART_SHAPE = chartShape as unknown as Lesson;

function releaseOneLessons(): Lesson[] {
  return [
    { ...TEXT_CHOICE, id: 'seats', title: 'Seats and who acts when', idea: "Your seat's name, and when it is your turn." },
    { ...TEXT_CHOICE, id: 'chart', title: 'How to read a chart', idea: 'Find your hand on the grid and read what to do.', minutes: 4, needs: ['seats'] },
  ];
}

export function installDevFixtures(): void {
  const preset = readItem('session', DEV_FIXTURES_KEY);
  if (preset === 'lesson') setLessonLibrary(libraryOf([TEXT_CHOICE, ALL_KINDS, SEATS_SHAPE, CHART_SHAPE]));
  if (preset === 'two') setLessonLibrary(libraryOf(releaseOneLessons()));
}
