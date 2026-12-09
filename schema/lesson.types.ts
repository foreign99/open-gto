import type { Seat, TableFormat } from './preflop.types.ts';

/**
 * Types for "Start from the basics" lessons (content/basics/<lessonId>.json).
 * `validate-lesson.ts` checks a parsed file against these; `lesson.schema.json` describes the
 * same shape for editors. The three must change together.
 */

/** Lesson ids are lower case words joined by hyphens, and they are the file and address names. */
export const LESSON_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_LESSON_ID_LENGTH = 40;

export function isLessonIdSyntax(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_LESSON_ID_LENGTH && LESSON_ID_PATTERN.test(value);
}

/** How sure the lesson is of what it says: rules of the game, exact arithmetic, or solver output. */
export const TRUTH_CLASSES = ['rules', 'exact', 'solver'] as const;
export type TruthClass = (typeof TRUTH_CLASSES)[number];

/** Release 1 step kinds. Release 2 adds number, slider-calc, equity-bar, outs-pick, sort-hands. */
export const STEP_KINDS = ['text', 'table-tap', 'table-order', 'grid-find', 'grid-read', 'choice'] as const;
export type StepKind = (typeof STEP_KINDS)[number];

/** Question kinds: every step kind that has a right answer and no animation. */
export const QUESTION_KINDS = ['table-tap', 'grid-find', 'grid-read', 'choice'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/**
 * The step and question kinds the lesson screen can show today: the kinds with a widget in
 * `app/src/components/lesson/widgets.ts`. A production build refuses lessons that use any other
 * kind (`validate-content.mjs --ready-only`, run by `prebuild`), so nobody meets a step that
 * cannot be played. Add a kind here in the same change that registers its widget; a unit test
 * keeps the two lists equal.
 */
export const READY_STEP_KINDS: readonly StepKind[] = ['text', 'choice'];
export const READY_QUESTION_KINDS: readonly QuestionKind[] = ['choice'];

/**
 * Named functions in `poker-maths.ts` that a `formula` answer may call. Empty until that
 * file exists (release 2, task B1); each new name is added here and in `lesson.schema.json`.
 */
export const KNOWN_FORMULAS: readonly string[] = [];

export type Street = 'preflop' | 'postflop';
export const STREETS: readonly Street[] = ['preflop', 'postflop'];

/** `player` is the table size the player last used. */
export type LessonFormat = TableFormat | 'player';
export const LESSON_FORMATS: readonly LessonFormat[] = ['player', '6max', '9max'];

/** What a lesson table draws besides the seats. */
export const TABLE_SHOWS = ['dealer', 'blinds', 'names', 'shares', 'board'] as const;
export type TableShow = (typeof TABLE_SHOWS)[number];

export interface LessonTable {
  format: LessonFormat;
  show?: TableShow[];
  /** Seats still in the hand; every other seat is drawn folded. Default: all seats. */
  inHand?: Seat[];
}

/** Seat rules, computed from the table model so the answer can never disagree with it. */
export const SEAT_RULES = ['firstToAct', 'lastToAct', 'nextButton'] as const;
export type SeatRule = (typeof SEAT_RULES)[number];

export type SeatAnswer =
  | { seat: Seat }
  | { rule: 'firstToAct' | 'lastToAct'; street: Street }
  | { rule: 'nextButton' };

/**
 * `key` is the index of the right option. It is a hand-typed answer, listed for content review.
 * For `playersToAct` the right option is the one whose text is the computed number in digits,
 * at every table size the question is asked at (the validator checks it). The rule assumes
 * everyone before the seat folded.
 */
export type ChoiceAnswer = { key: number } | { rule: 'playersToAct'; seat: Seat };

export const HAND_KINDS = ['pair', 'suited', 'offsuit'] as const;
export type HandKind = (typeof HAND_KINDS)[number];

/** Either named hands, found one after the other, or one hand of a kind chosen at run time. */
export type GridFindAnswer = { hands: string[] } | { pick: HandKind };

/** The hand is drawn at run time from hands the loaded chart is sure about. */
export interface GridReadAnswer {
  chart: 'raiseOrFold';
  seat: Seat;
}

interface StepBase {
  heading: string;
  text: string;
}

export interface TextStep extends StepBase {
  kind: 'text';
  table?: LessonTable;
}

export interface TableTapStep extends StepBase {
  kind: 'table-tap';
  ask: string;
  table: LessonTable;
  answer: SeatAnswer;
  onRight: string;
}

export interface TableOrderStep extends StepBase {
  kind: 'table-order';
  ask: string;
  table: LessonTable;
  order: Street;
}

export interface GridFindStep extends StepBase {
  kind: 'grid-find';
  ask: string;
  answer: GridFindAnswer;
  onRight: string;
}

export interface GridReadStep extends StepBase {
  kind: 'grid-read';
  ask: string;
  answer: GridReadAnswer;
  onRight: string;
}

export interface ChoiceStep extends StepBase {
  kind: 'choice';
  ask: string;
  options: string[];
  answer: ChoiceAnswer;
  onRight: string;
}

export type LessonStep =
  | TextStep
  | TableTapStep
  | TableOrderStep
  | GridFindStep
  | GridReadStep
  | ChoiceStep;

interface QuestionBase {
  ask: string;
  /** Shown after a wrong answer. */
  why: string;
  /** Table sizes this question can be asked at. Omitted means both. */
  formats?: TableFormat[];
}

export interface TableTapQuestion extends QuestionBase {
  kind: 'table-tap';
  table?: LessonTable;
  answer: SeatAnswer;
}

export interface GridFindQuestion extends QuestionBase {
  kind: 'grid-find';
  answer: GridFindAnswer;
}

export interface GridReadQuestion extends QuestionBase {
  kind: 'grid-read';
  answer: GridReadAnswer;
}

export interface ChoiceQuestion extends QuestionBase {
  kind: 'choice';
  options: string[];
  answer: ChoiceAnswer;
}

export type LessonQuestion =
  | TableTapQuestion
  | GridFindQuestion
  | GridReadQuestion
  | ChoiceQuestion;

export interface Lesson {
  /** Lower case words joined by hyphens. Must equal the file name. */
  id: string;
  title: string;
  /** The one idea, in one line. */
  idea: string;
  minutes: number;
  truth: TruthClass;
  /** Ids of lessons to pass first. Each must come earlier in the ladder. */
  needs: string[];
  steps: LessonStep[];
  questions: { ask: number; pool: LessonQuestion[] };
}

/** `content/basics/index.json`: ladder order and the lessons each screen leans on. */
export interface BasicsIndex {
  lessons: string[];
  /** Screen key (for example `learn`) to the lesson ids that screen depends on, in order. */
  screens: Record<string, string[]>;
}

export const MIN_STEPS = 4;
export const MAX_STEPS = 6;
